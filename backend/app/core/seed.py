"""Copy bundled seed data into the configured data directories on startup.

Render's free tier has an empty, ephemeral disk. Small data files are shipped
in the repo under backend/seed_data and copied in if missing.
"""
import shutil
from pathlib import Path

from app.core.config import settings
from app.core.logging_config import get_logger

logger = get_logger(__name__)

SEED_DIR = Path(__file__).resolve().parent.parent.parent / "seed_data"


def seed_data_if_missing() -> None:
    if not SEED_DIR.exists():
        logger.info("No seed_data directory found, skipping seeding")
        return

    targets = {
        "raw": Path(settings.raw_data_dir),
        "processed": Path(settings.processed_data_dir),
        "metadata": Path(settings.metadata_dir),
    }

    copied = 0
    for name, target_root in targets.items():
        src_root = SEED_DIR / name
        if not src_root.exists():
            continue
        for src in src_root.rglob("*"):
            if not src.is_file():
                continue
            dest = target_root / src.relative_to(src_root)
            if dest.exists():
                continue
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dest)
            copied += 1
    logger.info(f"Seed data: copied {copied} files")