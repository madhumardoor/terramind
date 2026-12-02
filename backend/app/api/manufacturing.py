"""
TerraMind AI - Manufacturing Industry Module API
-------------------------------------------------
Endpoints
---------
POST /manufacturing/inspect   Inspect image for defects
POST /manufacturing/train     Train on normal product images
GET  /manufacturing/model     Model information
GET  /manufacturing/health    Module health check
"""

import io
from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel
from PIL import Image

from app.core.logging_config import get_logger
from app.modules.manufacturing.inspector import ManufacturingInspector

logger = get_logger(__name__)
router = APIRouter(prefix="/manufacturing", tags=["Manufacturing"])

ALLOWED_TYPES = {"image/jpeg", "image/png", "image/bmp", "image/tiff"}


def _read_upload(upload: UploadFile) -> Image.Image:
    """Read uploaded file as PIL Image."""
    if upload.content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported type: {upload.content_type}. Use JPEG or PNG.",
        )
    contents = upload.file.read()
    try:
        return Image.open(io.BytesIO(contents)).convert("RGB")
    except Exception as e:
        raise HTTPException(status_code=422, detail=f"Cannot read image: {e}")


@router.get("/health")
async def manufacturing_health() -> dict:
    """Check Manufacturing module status and model availability."""
    inspector = ManufacturingInspector()
    info      = inspector.get_model_info()
    return {
        "status":          "ready" if info["model_available"] else "needs_training",
        "model_available": info["model_available"],
        "message":         (
            "Manufacturing module ready for inspection"
            if info["model_available"]
            else "No model fitted. POST normal images to /manufacturing/train"
        ),
    }


@router.get("/model")
async def get_model_info() -> dict:
    """Return information about the current inspection model."""
    inspector = ManufacturingInspector()
    return inspector.get_model_info()


@router.post("/inspect")
async def inspect_product(
    file:       UploadFile = File(..., description="Product image to inspect"),
    product_id: str        = "unknown",
) -> dict:
    """
    Inspect a product image for manufacturing defects.

    Upload a JPEG or PNG image of a product.
    Returns defect detection result with confidence score and recommendation.

    Requires a fitted model — POST normal images to /manufacturing/train first.
    """
    logger.info(f"Inspection requested: {file.filename}")

    pil_image = _read_upload(file)

    try:
        inspector = ManufacturingInspector()
        result    = inspector.inspect(
            image_source=pil_image,
            product_id=product_id or file.filename or "uploaded",
        )
        return result

    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        logger.error(f"Inspection failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/train")
async def train_model(
    files: list[UploadFile] = File(
        ...,
        description="10 or more normal (defect-free) product images",
    ),
) -> dict:
    """
    Train the defect detection model on normal product images.

    Upload at least 10 defect-free product images.
    The model learns what normal looks like and flags deviations.

    After training, use POST /manufacturing/inspect to test new products.
    """
    if len(files) < 10:
        raise HTTPException(
            status_code=422,
            detail=f"At least 10 normal images required. Got {len(files)}.",
        )

    logger.info(f"Training on {len(files)} uploaded images...")

    pil_images = []
    for upload in files:
        pil_images.append(_read_upload(upload))

    try:
        inspector = ManufacturingInspector()
        result    = inspector.train(pil_images)
        return result
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        logger.error(f"Training failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))