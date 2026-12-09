"""
TerraMind AI - Agriculture Industry Module API
-----------------------------------------------
Single endpoint that combines satellite, weather and document
intelligence into a unified agricultural analysis.

Endpoint
--------
POST /agriculture/analyse
    Run full agricultural intelligence analysis for a location.

GET /agriculture/health
    Check which data sources are available for analysis.
"""

from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional

from app.core.logging_config import get_logger
from app.modules.agriculture.analyser import AgricultureAnalyser
from app.core.config import settings

logger = get_logger(__name__)
router = APIRouter(prefix="/agriculture", tags=["Agriculture"])


class AgricultureRequest(BaseModel):
    latitude:        float  = 12.9716
    longitude:       float  = 77.5946
    location_name:   str    = "Bengaluru"
    query:           str    = "What are the main agricultural risks and crop conditions this season?"
    include_weather: bool   = True
    include_rag:     bool   = True


@router.get("/health")
async def agriculture_health() -> dict:
    """Check which data sources are available for agricultural analysis."""
    from pathlib import Path
    import json

    satellite_dir = Path(settings.processed_data_dir) / "satellite"
    rag_dir       = Path(settings.processed_data_dir) / "rag_index"

    satellite_available = bool(list(satellite_dir.glob("*_NDVI_stats.json"))) \
        if satellite_dir.exists() else False

    rag_available = (rag_dir / "faiss_index.bin").exists()

    return {
        "satellite_data_available": satellite_available,
        "rag_index_available":      rag_available,
        "weather_api_available":    True,
        "ready_for_analysis":       satellite_available,
        "message": (
            "All data sources ready for agricultural analysis"
            if satellite_available
            else "Missing satellite data — run POST /satellite/ndvi/process"
        ),
    }


@router.post("/analyse")
async def analyse_agriculture(request: AgricultureRequest) -> dict:
    """
    Run a full agricultural intelligence analysis.

    Combines:
    - Sentinel-2 NDVI vegetation health
    - NASA POWER weather data (30-day average)
    - Document RAG agricultural knowledge

    Returns a unified crop intelligence report with risk assessment.
    """
    logger.info(
        f"Agricultural analysis requested for {request.location_name}"
    )

    analyser = AgricultureAnalyser()
    report   = analyser.analyse(
        latitude=request.latitude,
        longitude=request.longitude,
        location_name=request.location_name,
        query=request.query,
        include_weather=request.include_weather,
        include_rag=request.include_rag,
    )

    return report