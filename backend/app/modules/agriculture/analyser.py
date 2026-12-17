"""
TerraMind AI - Agriculture Industry Module
--------------------------------------------
Combines satellite NDVI, weather data and document RAG
into a unified agricultural intelligence analysis.

This is the first complete industry module demonstrating
the full TerraMind AI platform capability.

Workflow:
    1. Load NDVI statistics from processed satellite data
    2. Fetch weather data from NASA POWER for the location
    3. Run RAG query against agricultural documents
    4. Combine into a structured crop intelligence report
    5. Assess overall agricultural risk level
"""

import importlib.util
import json
from datetime import date, timedelta
from pathlib import Path
from typing import Optional

from app.core.config import settings
from app.core.logging_config import get_logger
from app.engines.ingestion.nasa_power_connector import NASAPowerConnector
from app.engines.document.embedder import DocumentEmbedder
from app.engines.document.rag_generator import RAGGenerator

logger = get_logger(__name__)

SATELLITE_PROCESSED_DIR = Path(settings.processed_data_dir) / "satellite"
RAG_INDEX_DIR           = Path(settings.processed_data_dir) / "rag_index"

# Risk thresholds
NDVI_STRESS_THRESHOLD    = 0.2   # Below this = vegetation stress
RAINFALL_LOW_THRESHOLD   = 1.0   # mm/day — drought risk
RAINFALL_HIGH_THRESHOLD  = 15.0  # mm/day — flood risk
TEMP_HIGH_THRESHOLD      = 35.0  # degrees C — heat stress
HUMIDITY_HIGH_THRESHOLD  = 85.0  # % — disease risk


class AgricultureAnalyser:
    """
    Unified agricultural intelligence analyser.

    Combines satellite NDVI, NASA POWER weather and document RAG
    into a single crop health and risk assessment.

    Usage
    -----
        analyser = AgricultureAnalyser()
        report   = analyser.analyse(
            latitude=12.9716,
            longitude=77.5946,
            location_name="Bengaluru",
            query="What are the crop risks this season?",
        )
    """

    def _load_latest_ndvi_stats(self) -> Optional[dict]:
        """
        Load NDVI statistics from the most recently processed satellite tile.

        Returns:
            NDVI statistics dict or None if no processed data exists.
        """
        if not SATELLITE_PROCESSED_DIR.exists():
            logger.warning("No processed satellite directory found")
            return None

        stats_files = sorted(
            SATELLITE_PROCESSED_DIR.glob("*_NDVI_stats.json"),
            reverse=True,
        )

        if not stats_files:
            logger.warning("No NDVI statistics files found")
            return None

        with open(stats_files[0], encoding="utf-8") as f:
            stats = json.load(f)

        tile_name = stats_files[0].stem.replace("_NDVI_stats", "")
        logger.info(f"Loaded NDVI stats from: {tile_name}")
        return {"tile_name": tile_name, "stats": stats}

    def _fetch_weather(
        self,
        latitude: float,
        longitude: float,
        location_name: str,
    ) -> Optional[dict]:
        """
        Fetch recent weather data from NASA POWER.

        Returns:
            Weather summary dict or None if fetch fails.
        """
        try:
            end_date   = date.today() - timedelta(days=8)
            start_date = end_date - timedelta(days=29)

            connector = NASAPowerConnector()
            result    = connector.fetch(
                latitude=latitude,
                longitude=longitude,
                location_name=location_name,
                start_date=start_date,
                end_date=end_date,
            )

            if result["record"].processing_status.value == "success":
                logger.info("Weather data fetched successfully")
                return result["summary"]
            else:
                logger.warning("Weather fetch returned non-success status")
                return None

        except Exception as e:
            logger.error(f"Weather fetch failed: {e}")
            return None

    def _load_rag_index(self) -> Optional[DocumentEmbedder]:
        """
        Load the saved FAISS document index if it exists.

        Returns:
            Loaded DocumentEmbedder or None if no index exists.
        """
        index_path = RAG_INDEX_DIR / "faiss_index.bin"

        if not index_path.exists():
            logger.warning("No RAG index found — skipping document analysis")
            return None

        if importlib.util.find_spec("sentence_transformers") is None:
            logger.warning("sentence-transformers is not installed, skipping document analysis")
            return None

        embedder = DocumentEmbedder()
        embedder.load(RAG_INDEX_DIR)
        logger.info(f"RAG index loaded: {len(embedder.chunks)} chunks")
        return embedder

    def _assess_risk(
        self,
        ndvi_stats: Optional[dict],
        weather_summary: Optional[dict],
    ) -> dict:
        """
        Assess agricultural risk based on NDVI and weather data.

        Risk levels: LOW, MODERATE, HIGH, CRITICAL

        Args:
            ndvi_stats:      NDVI statistics dict.
            weather_summary: NASA POWER weather summary dict.

        Returns:
            Risk assessment dict with level, factors and score.
        """
        risk_factors = []
        risk_score   = 0

        # NDVI-based risks
        if ndvi_stats:
            stats = ndvi_stats.get("stats", {})
            mean_ndvi = stats.get("mean", 0)

            if mean_ndvi < NDVI_STRESS_THRESHOLD:
                risk_factors.append(
                    f"Low NDVI ({mean_ndvi:.3f}) indicates vegetation stress "
                    f"or predominantly urban/bare land"
                )
                risk_score += 2

            dominant = stats.get("dominant_class", "")
            if dominant == "non_vegetation":
                risk_factors.append(
                    "Dominant land cover is non-vegetation — "
                    "limited agricultural area detected"
                )
                risk_score += 1

        # Weather-based risks
        if weather_summary:
            rainfall = weather_summary.get("PRECTOTCORR", 0)
            temp     = weather_summary.get("T2M", 0)
            humidity = weather_summary.get("RH2M", 0)

            if rainfall < RAINFALL_LOW_THRESHOLD:
                risk_factors.append(
                    f"Low precipitation ({rainfall:.1f} mm/day avg) — "
                    f"drought stress risk"
                )
                risk_score += 2

            if rainfall > RAINFALL_HIGH_THRESHOLD:
                risk_factors.append(
                    f"High precipitation ({rainfall:.1f} mm/day avg) — "
                    f"waterlogging and flood risk"
                )
                risk_score += 2

            if temp > TEMP_HIGH_THRESHOLD:
                risk_factors.append(
                    f"High temperature ({temp:.1f}C avg) — "
                    f"heat stress risk for crops"
                )
                risk_score += 1

            if humidity > HUMIDITY_HIGH_THRESHOLD:
                risk_factors.append(
                    f"High humidity ({humidity:.1f}%) — "
                    f"elevated fungal disease risk"
                )
                risk_score += 1

        # Determine overall risk level
        if risk_score == 0:
            level = "LOW"
        elif risk_score <= 2:
            level = "MODERATE"
        elif risk_score <= 4:
            level = "HIGH"
        else:
            level = "CRITICAL"

        return {
            "level":        level,
            "score":        risk_score,
            "factors":      risk_factors,
            "factor_count": len(risk_factors),
        }

    def analyse(
        self,
        latitude: float = 12.9716,
        longitude: float = 77.5946,
        location_name: str = "Bengaluru",
        query: str = "What are the main agricultural risks and crop conditions?",
        include_weather: bool = True,
        include_rag: bool = True,
    ) -> dict:
        """
        Run a full agricultural intelligence analysis.

        Args:
            latitude:        Location latitude.
            longitude:       Location longitude.
            location_name:   Human-readable location name.
            query:           Agricultural question for RAG.
            include_weather: Whether to fetch live weather data.
            include_rag:     Whether to run document RAG analysis.

        Returns:
            Comprehensive agricultural intelligence report dict.
        """
        logger.info(
            f"Starting agricultural analysis for {location_name} "
            f"({latitude}, {longitude})"
        )

        report = {
            "location": {
                "name":      location_name,
                "latitude":  latitude,
                "longitude": longitude,
            },
            "satellite_analysis": None,
            "weather_analysis":   None,
            "document_analysis":  None,
            "risk_assessment":    None,
            "data_sources":       [],
        }

        # 1. Satellite NDVI analysis
        logger.info("Loading satellite NDVI data...")
        ndvi_data = self._load_latest_ndvi_stats()

        if ndvi_data:
            stats = ndvi_data["stats"]
            report["satellite_analysis"] = {
                "tile_name":      ndvi_data["tile_name"],
                "ndvi_mean":      stats.get("mean"),
                "ndvi_max":       stats.get("max"),
                "dominant_class": stats.get("dominant_class"),
                "class_coverage": stats.get("class_coverage"),
                "valid_pixels":   stats.get("valid_pixels"),
                "vegetation_health": (
                    "Good"     if stats.get("mean", 0) > 0.4 else
                    "Moderate" if stats.get("mean", 0) > 0.2 else
                    "Poor"
                ),
                "licence": "Contains modified Copernicus Sentinel data",
            }
            report["data_sources"].append("Sentinel-2 (Copernicus)")
            logger.info(
                f"NDVI analysis complete: mean={stats.get('mean')}, "
                f"health={report['satellite_analysis']['vegetation_health']}"
            )
        else:
            logger.warning("No satellite data available")

        # 2. Weather analysis
        if include_weather:
            logger.info("Fetching weather data from NASA POWER...")
            weather = self._fetch_weather(latitude, longitude, location_name)

            if weather:
                report["weather_analysis"] = {
                    "mean_temperature_c":  weather.get("T2M"),
                    "max_temperature_c":   weather.get("T2M_MAX"),
                    "min_temperature_c":   weather.get("T2M_MIN"),
                    "precipitation_mm_day": weather.get("PRECTOTCORR"),
                    "relative_humidity_pct": weather.get("RH2M"),
                    "wind_speed_ms":       weather.get("WS2M"),
                    "solar_irradiance":    weather.get("ALLSKY_SFC_SW_DWN"),
                    "period":             "30-day average",
                    "source":             "NASA POWER",
                }
                report["data_sources"].append("NASA POWER")
                logger.info("Weather analysis complete")

        # 3. Document RAG analysis
        if include_rag:
            logger.info("Running document RAG analysis...")
            embedder = self._load_rag_index()

            if embedder:
                try:
                    generator = RAGGenerator(
                        embedder=embedder,
                        top_k=3,
                    )
                    rag_result = generator.answer(query)
                    report["document_analysis"] = {
                        "query":       query,
                        "answer":      rag_result["answer"],
                        "sources":     rag_result["sources"],
                        "chunks_used": rag_result["chunks_used"],
                        "model":       rag_result["model"],
                    }
                    report["data_sources"].append("Document RAG")
                    logger.info("Document analysis complete")
                except Exception as e:
                    logger.error(f"RAG analysis failed: {e}")
            else:
                logger.info(
                    "No RAG index available — "
                    "upload documents via POST /document/upload to enable"
                )

        # 4. Risk assessment
        logger.info("Computing risk assessment...")
        report["risk_assessment"] = self._assess_risk(
            ndvi_data,
            report.get("weather_analysis"),
        )

        logger.info(
            f"Agricultural analysis complete for {location_name}. "
            f"Risk level: {report['risk_assessment']['level']}"
        )

        return report
