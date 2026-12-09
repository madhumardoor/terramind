"""Lightweight RAG: Gemini embeddings + numpy cosine search (no PyTorch)."""
import json
from pathlib import Path

import numpy as np

from app.core.config import settings

EMBED_MODEL = "gemini-embedding-001"
INDEX_NAME = "light_index.npz"
CHUNKS_NAME = "light_chunks.json"


def _client():
    from google import genai
    return genai.Client(api_key=settings.gemini_api_key)


def _embed(texts: list[str], task: str) -> np.ndarray:
    import time
    from google.genai import types
    client = _client()
    vectors = []
    for i in range(0, len(texts), 20):
        batch = texts[i:i + 20]
        for attempt in range(6):
            try:
                res = client.models.embed_content(
                    model=EMBED_MODEL,
                    contents=batch,
                    config=types.EmbedContentConfig(task_type=task),
                )
                break
            except Exception as e:
                if "429" in str(e) and attempt < 5:
                    time.sleep(10 * (attempt + 1))
                    continue
                raise
        vectors.extend(e.values for e in res.embeddings)
        time.sleep(1.5)  # stay under the free-tier per-minute limit
    arr = np.array(vectors, dtype="float32")
    return arr / np.linalg.norm(arr, axis=1, keepdims=True)


def _chunk(text: str, size: int = 800, overlap: int = 150) -> list[str]:
    chunks, start = [], 0
    while start < len(text):
        chunks.append(text[start:start + size])
        start += size - overlap
    return [c.strip() for c in chunks if len(c.strip()) > 50]


def build_index(pdf_dir: Path, out_dir: Path) -> int:
    import pymupdf
    chunks = []
    for pdf in sorted(Path(pdf_dir).glob("*.pdf")):
        with pymupdf.open(pdf) as doc:
            text = "\n".join(page.get_text() for page in doc)
        for n, c in enumerate(_chunk(text)):
            chunks.append({"text": c, "source_name": pdf.name, "chunk_id": n})
    if not chunks:
        raise ValueError(f"No usable text found in PDFs under {pdf_dir}")
    vectors = _embed([c["text"] for c in chunks], "RETRIEVAL_DOCUMENT")
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(out_dir / INDEX_NAME, vectors=vectors)
    (out_dir / CHUNKS_NAME).write_text(json.dumps(chunks), encoding="utf-8")
    return len(chunks)


_cache = {}


def search(query: str, top_k: int = 3) -> list[dict]:
    idx_dir = Path(settings.processed_data_dir) / "rag_index"
    if "v" not in _cache:
        index_file, chunks_file = idx_dir / INDEX_NAME, idx_dir / CHUNKS_NAME
        if not index_file.exists() or not chunks_file.exists():
            return []
        _cache["v"] = np.load(index_file)["vectors"]
        _cache["c"] = json.loads(chunks_file.read_text(encoding="utf-8"))
    q = _embed([query], "RETRIEVAL_QUERY")[0]
    scores = _cache["v"] @ q
    best = np.argsort(scores)[::-1][:top_k]
    return [{**_cache["c"][i], "score": float(scores[i])} for i in best]