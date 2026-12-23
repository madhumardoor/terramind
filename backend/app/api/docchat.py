"""Search uploaded files with BM25 keyword ranking. No AI calls, no cost."""
import html
import io
import math
import re
import time
import uuid
import zipfile
from collections import Counter

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from pypdf import PdfReader

from app.api import docdb

router = APIRouter(prefix="/docchat", tags=["Document search"])
MAX_BYTES, MAX_FILES, MAX_SESSIONS, TTL = 5 * 1024 * 1024, 8, 20, 3600
_sessions: dict = {}
STOP = set("a an and are as at be by can do does for from how i in is it me of on or tell that the "
           "this to was were what when where which who why will with about give show".split())


def _words(text):
    return [w[:-1] if len(w) > 3 and w.endswith("s") else w
            for w in re.findall(r"\w+", text.lower()) if w not in STOP]


def _pages(name, data):
    kind = name.lower().rsplit(".", 1)[-1]
    if kind == "pdf":
        return [(n, p.extract_text() or "") for n, p in enumerate(PdfReader(io.BytesIO(data)).pages, 1)]
    if kind == "docx":
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            if z.getinfo("word/document.xml").file_size > 20 * 1024 * 1024:
                raise HTTPException(413, "Document is too large.")
            xml = z.read("word/document.xml").decode("utf-8")
        return [(1, html.unescape(re.sub(r"<[^>]+>", "", xml.replace("</w:p>", " "))))]
    if kind in ("txt", "md", "csv"):
        return [(1, data.decode("utf-8", errors="replace"))]
    raise HTTPException(415, "Use PDF, DOCX, TXT, MD or CSV files.")


def _passages(name, data):
    try:
        pages = _pages(name, data)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(422, "Could not read this file.")
    out = []
    for number, text in pages:
        # keep table rows apart; split prose into sentences
        kind = name.lower().rsplit(".", 1)[-1]
        parts = text.splitlines() if kind == "csv" else re.split(r"(?<=[.!?])\s+", " ".join(text.split()))
        parts = [p[i:i + 500] for p in parts if p.strip() for i in range(0, len(p), 500)]
        for i in range(0, len(parts), 2):
            passage = " ".join(parts[i:i + 3])
            out.append({"file": name, "page": number, "text": passage, "words": Counter(_words(passage))})
    if not out:
        raise HTTPException(422, "No text found. Scanned pages are not supported.")
    if len(out) > 3000:
        raise HTTPException(413, "Document is too long.")
    return out


@router.post("/upload")
def upload(file: UploadFile = File(...), session_id: str = Form("")):
    for key in [k for k, s in _sessions.items() if time.time() - s["time"] > TTL]:
        del _sessions[key]
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "File is larger than 5 MB.")
    name = (file.filename or "document")[:120]
    session = _sessions.get(session_id)
    if session and name not in session["files"] and len(session["files"]) >= MAX_FILES:
        raise HTTPException(413, f"Up to {MAX_FILES} files at a time.")
    passages = _passages(name, data)
    if not session:
        while len(_sessions) >= MAX_SESSIONS:
            del _sessions[min(_sessions, key=lambda k: _sessions[k]["time"])]
        session_id = uuid.uuid4().hex
        session = _sessions[session_id] = {"files": {}, "time": 0}
    session["files"][name] = passages
    docdb.save_file(session_id, name, passages)
    session["time"] = time.time()
    return {"session_id": session_id, "files": list(session["files"])}


class Question(BaseModel):
    session_id: str
    question: str = Field(min_length=1, max_length=500)


def _answer(body: Question):
    session = _sessions.get(body.session_id)
    if not session:
        raise HTTPException(404, "Your files expired. Please upload them again.")
    session["time"] = time.time()
    rows = [p for passages in session["files"].values() for p in passages]
    query = set(_words(body.question))
    generic = {"pdf", "file", "document", "doc", "summary", "summarise", "summarize", "overview", "describe", "content"}
    if re.search(r"\b(about|summary|summari[sz]e|overview|describe)\b", body.question.lower()) and not query - generic:
        safe_text = lambda t: re.sub(r"([\\`*_{}\[\]<>()#+\-.!|~])", r"\\\1", t)
        parts, sources = [], []
        for name, passages in session["files"].items():
            total = Counter()
            for p in passages:
                total.update({w: n for w, n in p["words"].items() if len(w) > 3 and not w.isdigit()})
            common = ", ".join(w for w, _ in total.most_common(8))
            opening = " ".join(p["text"] for p in passages[::2][:3])[:700]
            parts.append(f"**{safe_text(name)}**\n\nFrequent words: {safe_text(common)}\n\nIt begins:\n\n> {safe_text(opening)}")
            sources.append(f"{name} (page {passages[0]['page']})")
        return {"answer": "\n\n".join(parts), "sources": sources, "cached": False}
    average = sum(sum(r["words"].values()) for r in rows) / len(rows) or 1
    weight = {}
    for w in query:
        found = sum(1 for r in rows if w in r["words"])
        weight[w] = math.log(1 + (len(rows) - found + 0.5) / (found + 0.5))

    def score(row):
        length = sum(row["words"].values())
        return sum(weight[w] * row["words"][w] * 2.5 / (row["words"][w] + 1.5 * (0.25 + 0.75 * length / average))
                   for w in query if w in row["words"])

    ranked = sorted(((score(r), i) for i, r in enumerate(rows)), key=lambda x: (-x[0], x[1]))
    matches = [rows[i] for s, i in ranked if s > 0]
    if not matches:
        return {"answer": "Nothing in your files matches those words. Try words used in the documents.",
                "sources": [], "cached": False}
    top = matches[:4]
    for name in session["files"]:  # also show the best match from each other file
        best = next((m for m in matches if m["file"] == name), None)
        if best and all(t["file"] != name for t in top):
            top.append(best)
    safe = lambda t: re.sub(r"([\\`*_{}\[\]<>()#+\-.!|~])", r"\\\1", t)
    answer = "\n\n".join(f"**{safe(m['file'])}, page {m['page']}**\n\n> {safe(m['text'])}" for m in top)
    return {"answer": answer, "sources": sorted({f"{m['file']} (page {m['page']})" for m in top}), "cached": False}


@router.post("/ask")
def ask(body: Question):
    result = _answer(body)
    docdb.save_question(body.session_id, body.question, result["answer"])
    return result
