"""
TerraMind AI - Manufacturing Inspection Module
------------------------------------------------
Industrial defect detection using ResNet50 feature extraction
and PCA anomaly detection.

Workflow:
    1. Load image from file path or bytes
    2. Preprocess to 224x224 ImageNet-normalised tensor
    3. Extract 2048-dim ResNet50 features
    4. Run PCA anomaly detection
    5. Return structured inspection result with confidence

The PCA model must be fitted on normal (defect-free) images first.
Use POST /manufacturing/train to fit the model on your product images.
Then use POST /manufacturing/inspect to inspect new images.

Supported image formats: JPEG, PNG, BMP, TIFF
"""

import json
from pathlib import Path
from typing import Union
from datetime import datetime, timezone

from app.core.logging_config import get_logger
from app.engines.vision.image_preprocessor import ImagePreprocessor
from app.engines.vision.feature_extractor import ResNetFeatureExtractor
from app.engines.vision.anomaly_detector import PCAAnomalyDetector
from app.core.config import settings

logger = get_logger(__name__)

MODEL_DIR = Path(settings.processed_data_dir) / "vision_models"


class ManufacturingInspector:
    """
    Industrial quality inspection using vision AI.

    Uses ResNet50 + PCA anomaly detection to identify
    defective products without requiring labelled defect data.

    Only normal (good) product images are needed for training.
    The system learns what normal looks like, then flags deviations.

    Usage
    -----
        inspector = ManufacturingInspector()

        # Train on normal images
        inspector.train(image_paths=["img1.jpg", "img2.jpg", ...])

        # Inspect a new image
        result = inspector.inspect("new_product.jpg")
        print(result["label"])       # NORMAL or DEFECTIVE
        print(result["confidence"])  # 0.0 to 1.0
    """

    # Risk level thresholds
    RISK_LEVELS = {
        "CRITICAL": 0.8,
        "HIGH":     0.6,
        "MODERATE": 0.4,
        "LOW":      0.0,
    }

    def __init__(self):
        self.preprocessor = ImagePreprocessor()
        self.extractor    = None   # Lazy load — ResNet50 is 100MB
        self.detector     = None
        self._model_loaded = False

    def _get_extractor(self) -> ResNetFeatureExtractor:
        """Load ResNet50 feature extractor once."""
        if self.extractor is None:
            logger.info("Loading ResNet50 feature extractor...")
            self.extractor = ResNetFeatureExtractor()
        return self.extractor

    def _load_model(self) -> bool:
        """
        Load a previously saved PCA model.

        Returns:
            True if model loaded successfully, False if no model exists.
        """
        if self._model_loaded:
            return True

        model_path = MODEL_DIR / "pca_anomaly_detector.pkl"
        if not model_path.exists():
            logger.warning("No fitted model found. Train first.")
            return False

        self.detector = PCAAnomalyDetector()
        metadata = self.detector.load(MODEL_DIR)
        self._model_loaded = True

        logger.info(
            f"Model loaded: threshold={self.detector.threshold:.6f}, "
            f"trained on {metadata.get('n_training_images', '?')} images"
        )
        return True

    def get_model_info(self) -> dict:
        """
        Return information about the current model state.

        Returns:
            Dict with model availability, threshold, training info.
        """
        model_path    = MODEL_DIR / "pca_anomaly_detector.pkl"
        metadata_path = MODEL_DIR / "pca_anomaly_detector_metadata.json"

        if not model_path.exists():
            return {
                "model_available": False,
                "message": "No model fitted. POST to /manufacturing/train first.",
            }

        metadata = {}
        if metadata_path.exists():
            with open(metadata_path, encoding="utf-8") as f:
                metadata = json.load(f)

        return {
            "model_available":    True,
            "model_type":         "PCA Anomaly Detector",
            "feature_extractor":  "ResNet50 (ImageNet, 2048-dim)",
            "n_training_images":  metadata.get("n_training_images"),
            "threshold":          metadata.get("threshold"),
            "explained_variance": metadata.get("explained_variance"),
            "n_components":       metadata.get("n_components"),
        }

    def train(self, image_sources: list) -> dict:
        """
        Train the anomaly detector on normal (defect-free) product images.

        Args:
            image_sources: List of image paths or PIL Images.
                           All images must be defect-free products.
                           Minimum 10 images recommended.

        Returns:
            Training statistics dict.

        Raises:
            ValueError: If fewer than 10 images provided.
        """
        if len(image_sources) < 10:
            raise ValueError(
                f"At least 10 normal images required. Got {len(image_sources)}."
            )

        logger.info(f"Training on {len(image_sources)} normal images...")

        extractor = self._get_extractor()
        tensors   = self.preprocessor.preprocess_batch(image_sources)
        features  = extractor.extract_batch(tensors)

        self.detector = PCAAnomalyDetector(n_components=50)
        stats = self.detector.fit(features)

        MODEL_DIR.mkdir(parents=True, exist_ok=True)
        self.detector.save(MODEL_DIR)
        self._model_loaded = True

        logger.info(
            f"Training complete: threshold={stats['threshold']:.6f}, "
            f"variance={stats['explained_variance_ratio']:.1%}"
        )
        return {
            "status":             "trained",
            "n_images":           len(image_sources),
            "threshold":          stats["threshold"],
            "explained_variance": stats["explained_variance_ratio"],
            "mean_error":         stats["mean_error"],
            "model_saved_to":     str(MODEL_DIR),
        }

    def inspect(
        self,
        image_source,
        product_id: str = "unknown",
    ) -> dict:
        """
        Inspect an image for manufacturing defects.

        Args:
            image_source: File path, bytes, or PIL Image.
            product_id:   Optional product identifier for the report.

        Returns:
            Inspection result dict with:
                label         - NORMAL or DEFECTIVE
                is_defective  - boolean
                confidence    - 0.0 to 1.0
                anomaly_score - raw PCA reconstruction error
                risk_level    - LOW / MODERATE / HIGH / CRITICAL
                recommendation - action to take
                timestamp     - UTC ISO timestamp

        Raises:
            RuntimeError: If no model has been trained.
        """
        if not self._load_model():
            raise RuntimeError(
                "No fitted model available. "
                "POST normal images to /manufacturing/train first."
            )

        extractor = self._get_extractor()

        # Preprocess and extract features
        tensor   = self.preprocessor.preprocess(image_source)
        features = extractor.extract(tensor)

        # Run anomaly detection
        result = self.detector.predict(features)

        # Determine risk level from confidence
        confidence  = result["confidence"]
        is_defective = result["is_anomaly"]

        risk_level = "LOW"
        if is_defective:
            if confidence >= self.RISK_LEVELS["CRITICAL"]:
                risk_level = "CRITICAL"
            elif confidence >= self.RISK_LEVELS["HIGH"]:
                risk_level = "HIGH"
            else:
                risk_level = "MODERATE"

        # Generate recommendation
        if not is_defective:
            recommendation = "Product passes quality inspection. Approve for shipment."
        elif risk_level == "CRITICAL":
            recommendation = "Critical defect detected. Reject immediately. Do not ship."
        elif risk_level == "HIGH":
            recommendation = "Significant defect detected. Reject and investigate."
        else:
            recommendation = "Potential defect detected. Manual review recommended."

        inspection_result = {
            "product_id":    product_id,
            "label":         "DEFECTIVE" if is_defective else "NORMAL",
            "is_defective":  is_defective,
            "confidence":    round(confidence, 4),
            "anomaly_score": result["anomaly_score"],
            "threshold":     result["threshold"],
            "risk_level":    risk_level if is_defective else "NONE",
            "recommendation": recommendation,
            "timestamp":     datetime.now(timezone.utc).isoformat(),
            "model_info": {
                "type":      "PCA + ResNet50",
                "threshold": result["threshold"],
            },
        }

        logger.info(
            f"Inspection result for {product_id}: "
            f"{inspection_result['label']} "
            f"(confidence={confidence:.1%}, risk={risk_level})"
        )

        return inspection_result