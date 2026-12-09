from pathlib import Path

ROOT = Path("backend/app")
IMPORT_LINE = "from app.core.config import settings\n"

REPLACEMENTS = {
    'Path("../data/processed/satellite")': 'Path(settings.processed_data_dir) / "satellite"',
    'Path("../data/processed/rag_index")': 'Path(settings.processed_data_dir) / "rag_index"',
    'Path("../data/processed/vision_models")': 'Path(settings.processed_data_dir) / "vision_models"',
    'Path("../data/raw/satellite")': 'Path(settings.raw_data_dir) / "satellite"',
}

FILES = [
    "api/agriculture.py",
    "api/satellite.py",
    "api/vision.py",
    "engines/geospatial/satellite_processor.py",
    "modules/agriculture/analyser.py",
    "modules/manufacturing/inspector.py",
]

for rel in FILES:
    p = ROOT / rel
    text = p.read_text(encoding="utf-8")
    for old, new in REPLACEMENTS.items():
        text = text.replace(old, new)
    if "from app.core.config import settings" not in text:
        # insert after the last top-level import line
        lines = text.splitlines(keepends=True)
        last = 0
        for i, line in enumerate(lines):
            if line.startswith(("import ", "from ")):
                last = i
        lines.insert(last + 1, IMPORT_LINE)
        text = "".join(lines)
    p.write_text(text, encoding="utf-8")
    print("fixed", rel)