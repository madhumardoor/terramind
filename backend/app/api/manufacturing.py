"""
TerraMind AI - Manufacturing Industry Module API
-------------------------------------------------
Endpoints
---------
POST /manufacturing/inspect   Inspect image for defects
POST /manufacturing/train     Train on normal product images
GET  /manufacturing/model     Model information
GET  /manufacturing/health    Module health check

Set ENABLE_INSPECTION=false on small servers (for example Render free,
512 MB) to block inspection and training, which load ResNet50 and can
crash the whole backend.

Set INSPECTION_ENGINE=gemini to inspect with Gemini instead. It needs no
training or local model, so it works even when ENABLE_INSPECTION=false.
"""

import importlib.util
import io
import os
import time
from collections import deque
from threading import Lock

from fastapi import APIRouter, File, HTTPException, UploadFile
from PIL import Image

from app.core.config import settings
from app.core.logging_config import get_logger
from app.modules.manufacturing.gemini_inspector import (
    MAX_BYTES,
    InspectionError,
    inspect_with_gemini,
)
from app.modules.manufacturing.inspector import ManufacturingInspector

logger = get_logger(__name__)
router = APIRouter(prefix="/manufacturing", tags=["Manufacturing"])

ALLOWED_TYPES = {"image/jpeg", "image/png", "image/bmp", "image/tiff", "image/webp"}

DISABLED_MESSAGE = (
    "Product inspection is turned off on this demo server because it has "
    "too little memory. It needs the full backend."
)


def _inspection_enabled() -> bool:
    """Inspection is on unless ENABLE_INSPECTION is set to a false value."""
    value = os.getenv("ENABLE_INSPECTION", "true").strip().lower()
    return value not in {"false", "0", "no", "off"}


def _require_inspection() -> None:
    """Refuse the request before any model is loaded."""
    if not _inspection_enabled():
        raise HTTPException(status_code=503, detail=DISABLED_MESSAGE)


def _use_gemini() -> bool:
    return os.getenv("INSPECTION_ENGINE", "local").strip().lower() == "gemini"


# Protects the Gemini quota, because the demo has no sign-in
MAX_PER_MINUTE = 10
_recent: deque = deque()
_recent_lock = Lock()


def _check_rate() -> None:
    with _recent_lock:
        now = time.monotonic()
        while _recent and now - _recent[0] >= 60:
            _recent.popleft()
        if len(_recent) >= MAX_PER_MINUTE:
            raise HTTPException(
                status_code=429,
                detail="Too many inspections. Please wait a minute.",
            )
        _recent.append(now)


def _read_upload(upload: UploadFile) -> Image.Image:
    """Read uploaded file as PIL Image."""
    if upload.content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported type: {upload.content_type}. Use JPEG, PNG or WebP.",
        )
    contents = upload.file.read()
    try:
        return Image.open(io.BytesIO(contents)).convert("RGB")
    except Exception as e:
        raise HTTPException(status_code=422, detail=f"Cannot read image: {e}")


@router.get("/health")
async def manufacturing_health() -> dict:
    """Check module status, model file, ML libraries and the on/off setting."""
    if _use_gemini():
        ready = bool(settings.gemini_api_key)
        return {
            "status": "ready" if ready else "unavailable",
            "engine": "gemini",
            "inspection_enabled": True,
            "message": "Gemini inspection ready" if ready else "The Gemini API key is missing.",
        }

    inspector = ManufacturingInspector()
    info = inspector.get_model_info()
    torch_ok = importlib.util.find_spec("torch") is not None
    torchvision_ok = importlib.util.find_spec("torchvision") is not None
    enabled = _inspection_enabled()
    ready = enabled and bool(info["model_available"]) and torch_ok and torchvision_ok

    if ready:
        message = "Manufacturing module ready for inspection"
    elif not enabled:
        message = DISABLED_MESSAGE
    elif not (torch_ok and torchvision_ok):
        message = "PyTorch or torchvision is not installed on this server. Use the full backend."
    else:
        message = "No model fitted. POST normal images to /manufacturing/train"

    return {
        "status": "ready" if ready else "unavailable",
        "model_available": info["model_available"],
        "torch_installed": torch_ok,
        "torchvision_installed": torchvision_ok,
        "inspection_enabled": enabled,
        "message": message,
    }


@router.get("/model")
async def get_model_info() -> dict:
    """Return information about the current inspection model."""
    inspector = ManufacturingInspector()
    return inspector.get_model_info()


@router.post("/inspect")
def inspect_product(
    file: UploadFile = File(..., description="Product image to inspect"),
    product_id: str = "unknown",
) -> dict:
    """
    Inspect a product image for manufacturing defects.

    Upload a JPEG, PNG or WebP image of a product.
    Returns defect detection result with confidence score and recommendation.

    Requires a fitted model. POST normal images to /manufacturing/train first.
    """
    if _use_gemini():
        _check_rate()
        try:
            return inspect_with_gemini(file.file.read(MAX_BYTES + 1), product_id)
        except InspectionError as e:
            raise HTTPException(status_code=e.status, detail=e.message)

    _require_inspection()
    logger.info(f"Inspection requested: {file.filename}")

    pil_image = _read_upload(file)

    try:
        inspector = ManufacturingInspector()
        return inspector.inspect(
            image_source=pil_image,
            product_id=product_id or file.filename or "uploaded",
        )
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        logger.error(f"Inspection failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/train")
def train_model(
    files: list[UploadFile] = File(
        ...,
        description="10 or more normal (defect-free) product images",
    ),
) -> dict:
    """
    Train the defect detection model on normal product images.

    Upload at least 10 defect-free product images.
    The model learns what normal looks like and flags deviations.
    """
    _require_inspection()

    if len(files) < 10:
        raise HTTPException(
            status_code=422,
            detail=f"At least 10 normal images required. Got {len(files)}.",
        )

    logger.info(f"Training on {len(files)} uploaded images...")
    pil_images = [_read_upload(upload) for upload in files]

    try:
        inspector = ManufacturingInspector()
        return inspector.train(pil_images)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        logger.error(f"Training failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))
