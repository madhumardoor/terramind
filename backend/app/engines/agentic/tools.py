import json
from functools import lru_cache
from pathlib import Path
from datetime import date, timedelta
from langchain_core.tools import tool

from app.core.config import settings

SATELLITE_DIR = Path(settings.processed_data_dir) / "satellite"
RAG_INDEX_DIR = Path(settings.processed_data_dir) / "rag_index"

SCOPE_NOTE = "This data covers ONLY Bengaluru, Karnataka, India. It does NOT cover other cities, states or countries."


@lru_cache(maxsize=1)
def _load_osm():
    """Load and parse the newest OSM file once; reused by every tool call."""
    from app.engines.geospatial.osm_processor import OSMProcessor

    osm_dir = Path(settings.raw_data_dir) / "osm"
    osm_files = sorted(osm_dir.glob("osm_amenities_*.json"), reverse=True)
    if not osm_files:
        return None, None
    processor = OSMProcessor()
    gdf = processor.load_from_file(osm_files[0])
    return processor, gdf


@tool
def get_ndvi_stats() -> str:
    """
    Get vegetation health statistics from the latest processed
    Sentinel-2 satellite image. Returns NDVI mean, max, dominant
    land cover class and class coverage percentages.
    Use this when you need to understand vegetation or crop health.
    """
    try:
        stats_files = sorted(SATELLITE_DIR.glob("*_NDVI_stats.json"), reverse=True)
        if not stats_files:
            return json.dumps({"error": "No NDVI data available."})
        with open(stats_files[0], encoding="utf-8") as f:
            stats = json.load(f)
        tile_name = stats_files[0].stem.replace("_NDVI_stats", "")
        return json.dumps({
            "IMPORTANT_DATA_SCOPE": "Satellite tile covers Bengaluru, Karnataka, India only",
            "tile_name": tile_name,
            "ndvi_mean": stats.get("mean"),
            "ndvi_max": stats.get("max"),
            "dominant_class": stats.get("dominant_class"),
            "class_coverage": stats.get("class_coverage"),
            "valid_pixels": stats.get("valid_pixels"),
            "vegetation_health": (
                "Good" if stats.get("mean", 0) > 0.4 else
                "Moderate" if stats.get("mean", 0) > 0.2 else "Poor"
            ),
            "source": "Sentinel-2 (Copernicus Open Licence)",
        })
    except Exception as e:
        return json.dumps({"error": str(e)})


@tool
def get_weather_data(latitude: float, longitude: float, location_name: str) -> str:
    """
    Get 30-day average weather data from NASA POWER for a location.
    Returns temperature, precipitation, humidity, wind speed and solar irradiance.
    Use this when you need weather or climate context for agricultural analysis.

    Args:
        latitude: Decimal degrees, e.g. 12.9716 for Bengaluru
        longitude: Decimal degrees, e.g. 77.5946 for Bengaluru
        location_name: Human-readable name, e.g. Bengaluru
    """
    try:
        from app.engines.ingestion.nasa_power_connector import NASAPowerConnector
        end_date = date.today() - timedelta(days=8)
        start_date = end_date - timedelta(days=29)
        connector = NASAPowerConnector()
        result = connector.fetch(
            latitude=latitude, longitude=longitude,
            location_name=location_name,
            start_date=start_date, end_date=end_date,
        )
        if result["record"].processing_status.value == "success":
            s = result["summary"]
            return json.dumps({
                "location": location_name,
                "period": f"{start_date} to {end_date}",
                "mean_temp_c": s.get("T2M"),
                "max_temp_c": s.get("T2M_MAX"),
                "min_temp_c": s.get("T2M_MIN"),
                "precipitation_mm": s.get("PRECTOTCORR"),
                "humidity_pct": s.get("RH2M"),
                "wind_speed_ms": s.get("WS2M"),
                "source": "NASA POWER (Public Domain)",
            })
        return json.dumps({"error": "Weather fetch failed"})
    except Exception as e:
        return json.dumps({"error": str(e)})


@tool
def get_osm_amenities(area_name: str) -> str:
    """
    Get a summary of amenity types and counts from OpenStreetMap
    for the ingested area. Returns counts of hospitals, schools,
    restaurants, banks and other amenities.
    Use this when you need to understand urban infrastructure or services.

    Args:
        area_name: Name of the area, e.g. Bengaluru
    """
    try:
        processor, gdf = _load_osm()
        if gdf is None:
            return json.dumps({"error": "No OSM data available."})
        summary = processor.get_amenity_summary(gdf)
        return json.dumps({
            "IMPORTANT_DATA_SCOPE": SCOPE_NOTE + " (bounding box 12.834-13.139N, 77.460-77.784E)",
            "data_covers": "Bengaluru, Karnataka, India only",
            "queried_area": area_name,
            "area_match": area_name.lower() in ["bengaluru", "bangalore", "karnataka"],
            "total_features": len(gdf),
            "unique_types": len(summary),
            "top_amenities": dict(list(summary.items())[:10]),
            "source": "OpenStreetMap (ODbL 1.0)",
            "warning": f"If user asked about '{area_name}' and it is not Bengaluru/Karnataka, state clearly that data is only available for Bengaluru and cannot answer for other regions.",
        })
    except Exception as e:
        return json.dumps({"error": str(e)})


@tool
def find_nearby_amenities(
    latitude: float, longitude: float,
    radius_metres: float, amenity_type: str
) -> str:
    """
    Find amenities of a specific type within a radius of a location.
    Returns count and names of nearest matching amenities.
    Use this for accessibility analysis or proximity queries.

    Args:
        latitude: Centre latitude in decimal degrees
        longitude: Centre longitude in decimal degrees
        radius_metres: Search radius in metres, e.g. 5000 for 5km
        amenity_type: OSM amenity type, e.g. hospital, school, bank
    """
    try:
        processor, gdf = _load_osm()
        if gdf is None:
            return json.dumps({"error": "No OSM data available."})
        filtered = processor.filter_by_amenity(gdf, amenity_type)
        nearby = processor.find_within_radius(filtered, latitude, longitude, radius_metres)
        results = []
        for _, row in nearby.head(10).iterrows():
            results.append({"name": row.get("name", "unnamed"), "distance_m": row.get("distance_m")})
        return json.dumps({
            "IMPORTANT_DATA_SCOPE": "This data covers ONLY Bengaluru, Karnataka, India. Results are from Bengaluru regardless of what location was requested.",
            "data_covers": "Bengaluru, Karnataka, India only",
            "amenity_type": amenity_type,
            "radius_m": radius_metres,
            "total_found": len(nearby),
            "nearest": results,
            "source": "OpenStreetMap (ODbL 1.0)",
        })
    except Exception as e:
        return json.dumps({"error": str(e)})


@tool
def search_documents(query: str) -> str:
    """
    Search the indexed document knowledge base (agriculture and
    domain reports) and return the most relevant passages with sources.
    Use ONLY for domain-knowledge questions such as crop diseases or
    farming practice, never for amenity or location queries.

    Args:
        query: The search query, e.g. crop disease management
    """
    try:
        from app.engines.document.light_rag import search
        results = search(query, top_k=3)
        if not results:
            return json.dumps({"error": "No document index available."})
        passages = [
            {"text": r["text"][:400], "source": r["source_name"], "score": round(r["score"], 3)}
            for r in results
        ]
        return json.dumps({"query": query, "results": passages, "total": len(passages)})
    except Exception as e:
        return json.dumps({"error": str(e)})


@tool
def assess_crop_risk(
    ndvi_mean: float, precipitation_mm: float,
    mean_temp_c: float, humidity_pct: float
) -> str:
    """
    Assess agricultural crop risk based on vegetation and weather data.
    Returns risk level (LOW/MODERATE/HIGH/CRITICAL) with specific factors.
    Use this after gathering NDVI and weather data to produce a risk assessment.

    Args:
        ndvi_mean: Mean NDVI value (0 to 1)
        precipitation_mm: Mean daily precipitation in mm
        mean_temp_c: Mean temperature in degrees Celsius
        humidity_pct: Mean relative humidity percentage
    """
    risk_factors = []
    risk_score = 0
    if ndvi_mean < 0.2:
        risk_factors.append(f"Low vegetation index ({ndvi_mean:.3f}) — crop stress")
        risk_score += 2
    if precipitation_mm < 1.0:
        risk_factors.append(f"Low rainfall ({precipitation_mm:.1f} mm/day) — drought risk")
        risk_score += 2
    elif precipitation_mm > 15.0:
        risk_factors.append(f"Excess rainfall ({precipitation_mm:.1f} mm/day) — waterlogging")
        risk_score += 2
    if mean_temp_c > 35.0:
        risk_factors.append(f"High temperature ({mean_temp_c:.1f}C) — heat stress")
        risk_score += 1
    if humidity_pct > 85.0:
        risk_factors.append(f"High humidity ({humidity_pct:.1f}%) — disease risk")
        risk_score += 1
    level = "CRITICAL" if risk_score >= 5 else "HIGH" if risk_score >= 3 else "MODERATE" if risk_score >= 1 else "LOW"
    return json.dumps({
        "risk_level": level,
        "risk_score": risk_score,
        "risk_factors": risk_factors,
        "summary": f"Agricultural risk is {level}. {len(risk_factors)} factor(s) identified.",
    })


@tool
def assess_urban_accessibility(latitude: float, longitude: float) -> str:
    """
    Assess urban infrastructure accessibility for a location in Bengaluru.
    Returns an overall accessibility score (0-100) with breakdown by
    healthcare, education, banking and food categories.
    Use this when asked about urban services, infrastructure quality,
    or how well-served an area is.

    Args:
        latitude:  Location latitude in decimal degrees
        longitude: Location longitude in decimal degrees
    """
    try:
        from app.modules.urban.analyser import UrbanAnalyser
        analyser = UrbanAnalyser()
        result = analyser.score_accessibility(latitude, longitude, radius_m=5000)
        return json.dumps({
            "IMPORTANT_DATA_SCOPE": "Bengaluru, Karnataka, India only",
            "overall_score": result["overall_score"],
            "overall_level": result["overall_level"],
            "category_scores": result["category_scores"],
            "category_details": {
                cat: {
                    "level": d["level"],
                    "nearest": d["nearest_name"],
                    "distance_m": d["nearest_dist_m"],
                }
                for cat, d in result["category_details"].items()
            },
            "source": "OpenStreetMap (ODbL 1.0)",
        })
    except Exception as e:
        return json.dumps({"error": str(e)})


def _hotspots(points, top_n=5, cell_deg=0.02):
    """Group (lon, lat, name) points into ~2 km grid cells and return the busiest cells."""
    cells = {}
    for lon, lat, name in points:
        key = (int(lon // cell_deg), int(lat // cell_deg))
        cells.setdefault(key, []).append((lon, lat, name))
    ranked = sorted(cells.values(), key=len, reverse=True)[:top_n]
    out = []
    for pts in ranked:
        clon = sum(p[0] for p in pts) / len(pts)
        clat = sum(p[1] for p in pts) / len(pts)
        named = sorted((p for p in pts if p[2]), key=lambda p: (p[0] - clon) ** 2 + (p[1] - clat) ** 2)
        out.append({
            "count": len(pts),
            "centre_lat": round(clat, 4),
            "centre_lon": round(clon, 4),
            "cell_size": "about 2 km x 2 km",
            "example_places_near_centre": [p[2] for p in named[:3]],
        })
    return out


@tool
def find_amenity_hotspots(amenity_type: str, top_n: int = 5) -> str:
    """
    Find where a type of amenity is most concentrated in Bengaluru, using the real
    data (about 2 km x 2 km areas ranked by count). Use this for questions such as
    "where are most schools concentrated?" or "which area has the most hospitals?".
    The result gives coordinates and example places, not neighbourhood names.

    Args:
        amenity_type: OSM amenity type, e.g. school, hospital, bank, restaurant, lake
        top_n: How many busiest areas to return (1 to 10)
    """
    try:
        processor, gdf = _load_osm()
        if gdf is None:
            return json.dumps({"error": "No OSM data available."})
        filtered = processor.filter_by_amenity(gdf, amenity_type)
        if len(filtered) == 0:
            return json.dumps({"error": f"No places of type '{amenity_type}' in the data."})
        pts = []
        for _, row in filtered.iterrows():
            name = row.get("name")
            pts.append((row.geometry.x, row.geometry.y, name if isinstance(name, str) and name else None))
        return json.dumps({
            "IMPORTANT_DATA_SCOPE": SCOPE_NOTE,
            "amenity_type": amenity_type,
            "total_places": len(pts),
            "busiest_areas": _hotspots(pts, max(1, min(int(top_n), 10))),
            "note": "Areas are grid cells given by coordinates. Do not name neighbourhoods that are not in this result.",
            "source": "OpenStreetMap (ODbL 1.0)",
        })
    except Exception as e:
        return json.dumps({"error": str(e)})


@tool
def find_place(name: str, amenity_type: str = "") -> str:
    """
    Look up a named place (a lake, school, hospital, bank, college ...) in the Bengaluru
    data and return its coordinates. Use this whenever the user names a specific place,
    so the map can move to it. Matching ignores upper/lower case and uses part of the name.

    Args:
        name: Name or part of the name, e.g. Ulsoor, Lalbagh, Manipal
        amenity_type: Optional type to narrow the search, e.g. lake, hospital
    """
    try:
        processor, gdf = _load_osm()
        if gdf is None:
            return json.dumps({"error": "No OSM data available."})
        q = name.strip().lower()
        if len(q) < 3:
            return json.dumps({"error": "Please give at least 3 letters of the name."})
        data = processor.filter_by_amenity(gdf, amenity_type) if amenity_type else gdf
        matches = []
        for _, row in data.iterrows():
            nm = row.get("name")
            if isinstance(nm, str) and q in nm.lower():
                matches.append({
                    "name": nm, "amenity_type": row.get("amenity"),
                    "latitude": round(row.geometry.y, 5), "longitude": round(row.geometry.x, 5),
                })
        matches.sort(key=lambda m: (m["name"].lower() != q, len(m["name"])))
        return json.dumps({
            "IMPORTANT_DATA_SCOPE": SCOPE_NOTE,
            "searched_for": name,
            "total_matches": len(matches),
            "matches": matches[:5],
            "note": "If there are no matches, say the place is not in the data. Do not guess coordinates.",
            "source": "OpenStreetMap (ODbL 1.0)",
        })
    except Exception as e:
        return json.dumps({"error": str(e)})


TERRAMIND_TOOLS = [
    get_ndvi_stats,
    get_weather_data,
    get_osm_amenities,
    find_nearby_amenities,
    find_amenity_hotspots,
    find_place,
    search_documents,
    assess_crop_risk,
    assess_urban_accessibility,
]