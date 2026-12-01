"""
TerraMind AI - Urban Infrastructure API
-----------------------------------------
Endpoints
---------
POST /urban/analyse         Full urban infrastructure analysis
GET  /urban/accessibility   Accessibility score for a location
GET  /urban/nearest         Nearest essential services
GET  /urban/summary         Overall infrastructure summary
GET  /urban/health          Module health check
"""

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from typing import Optional

from app.core.logging_config import get_logger
from app.modules.urban.analyser import UrbanAnalyser

logger = get_logger(__name__)
router = APIRouter(prefix="/urban", tags=["Urban Infrastructure"])


class UrbanRequest(BaseModel):
    latitude:      float = 12.9716
    longitude:     float = 77.5946
    location_name: str   = "Bengaluru City Centre"
    radius_m:      float = 5000


@router.get("/health")
async def urban_health() -> dict:
    """Check Urban module data availability."""
    from app.core.config import settings
    osm_dir   = settings.raw_data_dir / "osm"
    osm_files = list(osm_dir.glob("osm_amenities_*.json")) if osm_dir.exists() else []
    return {
        "status":        "ready" if osm_files else "no_data",
        "osm_available": bool(osm_files),
        "message":       "Urban module ready" if osm_files else "Run POST /ingestion/osm first",
    }


@router.get("/summary")
async def get_summary() -> dict:
    """Return overall infrastructure summary for the loaded area."""
    try:
        analyser = UrbanAnalyser()
        return analyser.get_infrastructure_summary()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/accessibility")
async def get_accessibility(
    lat:      float = Query(default=12.9716, description="Latitude"),
    lon:      float = Query(default=77.5946, description="Longitude"),
    radius_m: float = Query(default=5000, ge=500, le=20000, description="Radius in metres"),
) -> dict:
    """
    Get infrastructure accessibility score for a location.
    Returns overall score (0-100) and category breakdown.
    """
    try:
        analyser = UrbanAnalyser()
        return analyser.score_accessibility(lat, lon, radius_m)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/nearest")
async def get_nearest_services(
    lat:      float = Query(default=12.9716, description="Latitude"),
    lon:      float = Query(default=77.5946, description="Longitude"),
    radius_m: float = Query(default=5000, ge=500, le=20000, description="Radius in metres"),
    limit:    int   = Query(default=5, ge=1, le=20, description="Results per category"),
) -> dict:
    """Find nearest essential services (hospitals, schools, banks, restaurants)."""
    try:
        analyser = UrbanAnalyser()
        return analyser.find_nearest_services(lat, lon, radius_m, limit)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/analyse")
async def analyse_urban(request: UrbanRequest) -> dict:
    """
    Run a full urban infrastructure analysis for a location.

    Returns:
    - Urban health assessment
    - Accessibility score (0-100) with category breakdown
    - Nearest essential services
    - Infrastructure totals
    """
    logger.info(f"Urban analysis requested for {request.location_name}")
    try:
        analyser = UrbanAnalyser()
        return analyser.analyse(
            latitude=request.latitude,
            longitude=request.longitude,
            location_name=request.location_name,
            radius_m=request.radius_m,
        )
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))