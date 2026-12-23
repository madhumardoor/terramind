"""PostgreSQL storage. A database problem is logged and never breaks the search."""
import os
from pathlib import Path

import psycopg

from app.core.logging_config import get_logger

logger = get_logger(__name__)
_file = Path(__file__).resolve().parents[2] / ".env.postgres"


def _run(work):
    url = os.getenv("DATABASE_URL") or (_file.read_text(encoding="utf-8").strip() if _file.exists() else "")
    if not url:
        return
    try:
        with psycopg.connect(url, connect_timeout=5) as conn:
            work(conn)
    except Exception as error:
        logger.error(f"Database save failed: {error}")


def save_file(session_id, name, passages):
    def work(conn):
        conn.execute("DELETE FROM documents WHERE session_id = %s AND name = %s", (session_id, name))
        doc = conn.execute("INSERT INTO documents (session_id, name) VALUES (%s, %s) RETURNING id",
                           (session_id, name)).fetchone()[0]
        conn.cursor().executemany("INSERT INTO passages (document_id, page, content) VALUES (%s, %s, %s)",
                                  [(doc, p["page"], p["text"].replace(chr(0), "")) for p in passages])
    _run(work)


def save_question(session_id, question, answer):
    _run(lambda conn: conn.execute("INSERT INTO questions (session_id, question, answer) VALUES (%s, %s, %s)",
                                   (session_id, question, answer)))
