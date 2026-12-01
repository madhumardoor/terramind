"""
TerraMind AI - Urban Infrastructure Module
--------------------------------------------
Analyses urban infrastructure accessibility, amenity density,
and location suitability using OpenStreetMap data.

Capabilities:
    - Infrastructure accessibility scoring (0-100)
    - Amenity density analysis by category
    - Nearest essential services finder
    - Underserved area detection
    - Location suitability assessment
"""

import json
from pathlib import Path
from typing import Optional

from app.core.config import settings
from app.core.logging_config import get_logger
from app.engines.geospatial.osm_processor import OSMProcessor

logger = get_logger(__name__)

# Essential service categories for urban accessibility
ESSENTIAL_SERVICES = {
    "healthcare":  ["hospital"],
    "education":   ["school", "university"],
    "banking":     ["bank"],
    "food":        ["restaurant"],
}

# Accessibility thresholds in metres
ACCESS_THRESHOLDS = {
    "hospital":    5000,   # 5km for hospital
    "school":      2000,   # 2km for school
    "bank":        1000,   # 1km for bank
    "restaurant":  500,    # 500m for restaurant
}

# Scoring weights for overall accessibility score
SCORE_WEIGHTS = {
    "healthcare": 0.35,
    "education":  0.25,
    "banking":    0.20,
    "food":       0.20,
}


class UrbanAnalyser:
    """
    Urban infrastructure analyser using OpenStreetMap data.

    Usage
    -----
        analyser = UrbanAnalyser()
        report   = analyser.analyse(
            latitude=12.9716,
            longitude=77.5946,
            location_name="MG Road, Bengaluru",
            radius_m=5000,
        )
    """

    def __init__(self):
        self.processor = OSMProcessor()
        self._gdf = None

    def _load_data(self):
        """Load OSM data once and cache it."""
        if self._gdf is not None:
            return self._gdf

        osm_dir   = settings.raw_data_dir / "osm"
        osm_files = sorted(osm_dir.glob("osm_amenities_*.json"), reverse=True)

        if not osm_files:
            raise FileNotFoundError(
                "No OSM data found. Run POST /ingestion/osm first."
            )

        self._gdf = self.processor.load_from_file(osm_files[0])
        logger.info(f"Urban analyser loaded {len(self._gdf)} OSM features")
        return self._gdf

    def get_infrastructure_summary(self) -> dict:
        """
        Return a summary of all infrastructure in the dataset.

        Returns counts by amenity type, grouped into categories.
        """
        gdf     = self._load_data()
        summary = self.processor.get_amenity_summary(gdf)

        categorised = {}
        for category, amenities in ESSENTIAL_SERVICES.items():
            categorised[category] = {
                amenity: summary.get(amenity, 0)
                for amenity in amenities
            }

        return {
            "total_features":    len(gdf),
            "unique_types":      len(summary),
            "all_counts":        summary,
            "essential_services": categorised,
            "source":            "OpenStreetMap (ODbL 1.0)",
            "coverage_area":     "Bengaluru, Karnataka, India",
        }

    def score_accessibility(
        self,
        latitude: float,
        longitude: float,
        radius_m: float = 5000,
    ) -> dict:
        """
        Score infrastructure accessibility for a location (0-100).

        Scoring logic:
            For each essential service category:
            - Find the nearest feature within the threshold distance
            - Score = 100 if found within threshold, 0 if not found
            - Partial score if found but beyond threshold
            - Weighted sum gives overall score

        Args:
            latitude:  Location latitude.
            longitude: Location longitude.
            radius_m:  Search radius in metres.

        Returns:
            Accessibility report with overall score and category breakdown.
        """
        gdf = self._load_data()

        category_scores  = {}
        category_details = {}

        for category, amenities in ESSENTIAL_SERVICES.items():
            best_distance = None
            best_name     = None
            best_type     = None

            for amenity_type in amenities:
                filtered = self.processor.filter_by_amenity(gdf, amenity_type)
                if len(filtered) == 0:
                    continue

                nearby = self.processor.find_within_radius(
                    filtered, latitude, longitude, radius_m
                )

                if len(nearby) > 0:
                    nearest_dist = float(nearby.iloc[0]["distance_m"])
                    nearest_name = str(nearby.iloc[0]["name"])

                    if best_distance is None or nearest_dist < best_distance:
                        best_distance = nearest_dist
                        best_name     = nearest_name
                        best_type     = amenity_type

            threshold = ACCESS_THRESHOLDS.get(
                amenities[0], 2000
            )

            if best_distance is None:
                score = 0
                level = "No access"
            elif best_distance <= threshold * 0.5:
                score = 100
                level = "Excellent"
            elif best_distance <= threshold:
                score = int(100 * (1 - best_distance / threshold))
                level = "Good"
            elif best_distance <= threshold * 2:
                score = int(50 * (1 - (best_distance - threshold) / threshold))
                level = "Moderate"
            else:
                score = 0
                level = "Poor"

            category_scores[category]  = score
            category_details[category] = {
                "score":           score,
                "level":           level,
                "nearest_name":    best_name,
                "nearest_type":    best_type,
                "nearest_dist_m":  round(best_distance, 1) if best_distance else None,
                "threshold_m":     threshold,
            }

        # Weighted overall score
        overall = sum(
            category_scores.get(cat, 0) * weight
            for cat, weight in SCORE_WEIGHTS.items()
        )
        overall = round(overall, 1)

        overall_level = (
            "Excellent" if overall >= 80 else
            "Good"      if overall >= 60 else
            "Moderate"  if overall >= 40 else
            "Poor"
        )

        logger.info(
            f"Accessibility score for ({latitude}, {longitude}): "
            f"{overall} ({overall_level})"
        )

        return {
            "location":          {"latitude": latitude, "longitude": longitude},
            "overall_score":     overall,
            "overall_level":     overall_level,
            "search_radius_m":   radius_m,
            "category_scores":   category_scores,
            "category_details":  category_details,
            "source":            "OpenStreetMap (ODbL 1.0)",
        }

    def find_nearest_services(
        self,
        latitude: float,
        longitude: float,
        radius_m: float = 5000,
        limit: int = 5,
    ) -> dict:
        """
        Find the nearest essential services to a location.

        Args:
            latitude:  Location latitude.
            longitude: Location longitude.
            radius_m:  Search radius in metres.
            limit:     Maximum results per category.

        Returns:
            Dict with nearest services per category.
        """
        gdf     = self._load_data()
        results = {}

        for category, amenities in ESSENTIAL_SERVICES.items():
            category_results = []

            for amenity_type in amenities:
                filtered = self.processor.filter_by_amenity(gdf, amenity_type)
                if len(filtered) == 0:
                    continue

                nearby = self.processor.find_within_radius(
                    filtered, latitude, longitude, radius_m
                )

                for _, row in nearby.head(limit).iterrows():
                    category_results.append({
                        "name":        str(row["name"]),
                        "type":        amenity_type,
                        "distance_m":  round(float(row["distance_m"]), 1),
                    })

            category_results.sort(key=lambda x: x["distance_m"])
            results[category] = category_results[:limit]

        return {
            "location":        {"latitude": latitude, "longitude": longitude},
            "radius_m":        radius_m,
            "nearest_services": results,
            "source":          "OpenStreetMap (ODbL 1.0)",
        }

    def analyse(
        self,
        latitude:      float = 12.9716,
        longitude:     float = 77.5946,
        location_name: str   = "Bengaluru City Centre",
        radius_m:      float = 5000,
    ) -> dict:
        """
        Run a full urban infrastructure analysis for a location.

        Combines:
        - Infrastructure accessibility scoring
        - Nearest essential services
        - Overall urban health assessment

        Args:
            latitude:      Location latitude.
            longitude:     Location longitude.
            location_name: Human-readable name.
            radius_m:      Analysis radius in metres.

        Returns:
            Comprehensive urban infrastructure report.
        """
        logger.info(
            f"Urban analysis for {location_name} "
            f"({latitude}, {longitude}, r={radius_m}m)"
        )

        accessibility = self.score_accessibility(latitude, longitude, radius_m)
        nearest       = self.find_nearest_services(latitude, longitude, radius_m)
        summary       = self.get_infrastructure_summary()

        overall_score = accessibility["overall_score"]
        urban_health  = (
            "Well-served"     if overall_score >= 70 else
            "Adequately served" if overall_score >= 50 else
            "Underserved"     if overall_score >= 30 else
            "Critically underserved"
        )

        return {
            "location": {
                "name":      location_name,
                "latitude":  latitude,
                "longitude": longitude,
                "radius_m":  radius_m,
            },
            "urban_health":          urban_health,
            "accessibility":         accessibility,
            "nearest_services":      nearest["nearest_services"],
            "infrastructure_totals": {
                k: sum(v.values())
                for k, v in summary["essential_services"].items()
            },
            "data_sources": ["OpenStreetMap (ODbL 1.0)"],
        }