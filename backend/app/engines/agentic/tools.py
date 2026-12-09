
import json
from pathlib import Path
from datetime import date, timedelta
from langchain_core.tools import tool

from app.core.config import settings

SATELLITE_DIR = Path(settings.processed_data_dir) / "satellite"
RAG_INDEX_DIR = Path(settings.processed_data_dir) / "rag_index"

from functools import lru_cache


@lru_cache(maxsize=1)
def _load_osm():
    """Load and parse the newest OSM file once; reused by every tool call."""
    from app.engines.geospatial.osm_processor import OSMProcessor

    processor, gdf = _load_osm()
    if gdf is None:
        return json.dumps({"error": "No OSM data available."})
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
        import sys
        sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))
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
        import sys
        sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))
        from app.core.config import settings
        from app.engines.geospatial.osm_processor import OSMProcessor
        osm_dir = settings.raw_data_dir / "osm"
        osm_files = sorted(osm_dir.glob("osm_amenities_*.json"), reverse=True)
        if not osm_files:
            return json.dumps({"error": "No OSM data available."})
        processor = OSMProcessor()
        gdf = processor.load_from_file(osm_files[0])
        summary = processor.get_amenity_summary(gdf)
        return json.dumps({
            "IMPORTANT_DATA_SCOPE": "This data covers ONLY Bengaluru, Karnataka, India (bounding box 12.834-13.139N, 77.460-77.784E). It does NOT cover other cities, states or countries.",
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
        import sys
        sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))
        from app.core.config import settings
        from app.engines.geospatial.osm_processor import OSMProcessor
        osm_dir = settings.raw_data_dir / "osm"
        osm_files = sorted(osm_dir.glob("osm_amenities_*.json"), reverse=True)
        if not osm_files:
            return json.dumps({"error": "No OSM data available."})
        processor = OSMProcessor()
        gdf = processor.load_from_file(osm_files[0])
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
    Search the indexed document knowledge base for information
    relevant to a query. Returns the most semantically similar
    passages with source citations.
    Use this when you need domain knowledge or document-grounded information.

    Args:
        query: The search query, e.g. crop disease management
    """
    try:
        index_path = RAG_INDEX_DIR / "faiss_index.bin"
        if not index_path.exists():
            return json.dumps({"error": "No document index available."})
        import sys
        sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))
        from app.engines.document.embedder import DocumentEmbedder
        embedder = DocumentEmbedder()
        embedder.load(RAG_INDEX_DIR)
        results = embedder.search(query, top_k=3)
        passages = [{"text": r["text"][:300], "source": r["source_name"], "score": r["score"]} for r in results]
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
        import sys
        sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))
        from app.modules.urban.analyser import UrbanAnalyser
        analyser = UrbanAnalyser()
        result   = analyser.score_accessibility(latitude, longitude, radius_m=5000)
        return json.dumps({
            "IMPORTANT_DATA_SCOPE": "Bengaluru, Karnataka, India only",
            "overall_score":   result["overall_score"],
            "overall_level":   result["overall_level"],
            "category_scores": result["category_scores"],
            "category_details": {
                cat: {
                    "level":       d["level"],
                    "nearest":     d["nearest_name"],
                    "distance_m":  d["nearest_dist_m"],
                }
                for cat, d in result["category_details"].items()
            },
            "source": "OpenStreetMap (ODbL 1.0)",
        })
    except Exception as e:
        return json.dumps({"error": str(e)})


TERRAMIND_TOOLS = [
    get_ndvi_stats,
    get_weather_data,
    get_osm_amenities,
    find_nearby_amenities,
    search_documents,
    assess_crop_risk,
    assess_urban_accessibility,
]
