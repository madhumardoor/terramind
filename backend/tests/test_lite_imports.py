"""The live server has no PyTorch or sentence-transformers. The app must still start."""

import subprocess
import sys
from pathlib import Path

BLOCK_AND_IMPORT = """
import sys
from importlib.abc import MetaPathFinder

class Blocker(MetaPathFinder):
    def find_spec(self, name, path=None, target=None):
        if name.split(".")[0] in {"torch", "torchvision", "transformers", "sentence_transformers"}:
            raise ModuleNotFoundError("No module named " + name, name=name)

sys.meta_path.insert(0, Blocker())
import app.main
"""


def test_app_starts_without_heavy_libraries():
    backend = Path(__file__).resolve().parents[1]
    run = subprocess.run(
        [sys.executable, "-c", BLOCK_AND_IMPORT],
        cwd=backend, capture_output=True, text=True, timeout=180,
    )
    assert run.returncode == 0, run.stderr[-2000:]
