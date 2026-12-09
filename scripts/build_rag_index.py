import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root / "backend"))

from app.engines.document.light_rag import build_index

n = build_index(root / "data" / "raw" / "documents",
                root / "backend" / "seed_data" / "processed" / "rag_index")
print(f"Indexed {n} chunks")