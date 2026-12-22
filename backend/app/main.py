"""
TerraMind AI — Application Entry Point
----------------------------------------
Creates and configures the FastAPI application.
Registers all API routers.
Handles startup and shutdown events.

Run with:
    cd backend
    uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
"""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.api.docchat import router as docchat_router
from app.core.logging_config import setup_logging, get_logger
from app.core.seed import seed_data_if_missing
from app.api.health import router as health_router
from app.api.ingestion import router as ingestion_router
from app.api.geospatial import router as geospatial_router
from app.api.vision import router as vision_router
from app.api.satellite import router as satellite_router
from app.api.agriculture import router as agriculture_router
from app.api.agent import router as agent_router
from app.api.urban import router as urban_router
from app.api.manufacturing import router as manufacturing_router

# Initialise logging before anything else runs
setup_logging(
    log_level=settings.log_level,
    log_dir=settings.log_dir,
)

logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Manages application startup and shutdown.
    Code before `yield` runs at startup, code after at shutdown.
    """
    # --- Startup ---
    logger.info("=" * 60)
    logger.info(f"Starting {settings.app_name} v{settings.app_version}")
    logger.info(f"Environment : {settings.app_env}")
    logger.info(f"Debug mode  : {settings.debug}")
    logger.info(f"Log level   : {settings.log_level}")
    logger.info("=" * 60)

    # Ensure data directories exist on startup
    for dir_path in [
        settings.raw_data_dir,
        settings.processed_data_dir,
        settings.metadata_dir,
    ]:
        dir_path.mkdir(parents=True, exist_ok=True)
        logger.info(f"Data directory verified: {dir_path}")

    # Copy bundled seed data into the data directories if missing
    seed_data_if_missing()

    logger.info("TerraMind AI is ready")

    yield  # Application runs here

    # --- Shutdown ---
    logger.info("TerraMind AI is shutting down")


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "An autonomous, multimodal, multi-industry geospatial intelligence platform. "
        "Supports Agriculture, Manufacturing, Urban Infrastructure, Environment, "
        "Logistics, Healthcare, and Real Estate intelligence modules."
    ),
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# CORS — allow the local dev server and the deployed Vercel frontend
ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://localhost:3000",
    "https://terramindagent.vercel.app",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if settings.debug else ALLOWED_ORIGINS,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(health_router)
app.include_router(ingestion_router)
app.include_router(geospatial_router)
app.include_router(vision_router)
app.include_router(satellite_router)
app.include_router(agriculture_router)
app.include_router(agent_router)
app.include_router(urban_router)
app.include_router(manufacturing_router)
app.include_router(docchat_router)


@app.get("/", tags=["Root"])
async def root() -> dict:
    """Root endpoint. Confirms the API is reachable."""
    return {
        "message": f"Welcome to {settings.app_name}",
        "version": settings.app_version,
        "docs": "/docs",
        "health": "/health",
    }