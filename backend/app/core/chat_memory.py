"""
Chat memory stored in Redis.

Set REDIS_URL to turn it on. If it is not set, or Redis cannot be reached,
the agent still answers, just without stored memory.
"""

import json
import os

from app.core.logging_config import get_logger

logger = get_logger(__name__)

MAX_MESSAGES = 10
MAX_CHARS = 4000
TTL_SECONDS = 24 * 60 * 60  # a chat is forgotten after a day without messages

_client = None


def _get_client():
    """Connect on first use. Returns None when memory is not available."""
    global _client
    url = os.getenv("REDIS_URL", "").strip()
    if not url:
        return None
    if _client is None:
        import redis
        _client = redis.Redis.from_url(
            url,
            decode_responses=True,
            socket_connect_timeout=1,
            socket_timeout=1,
        )
    return _client


def _key(session_id: str) -> str:
    return f"terramind:chat:{session_id}"


def load_history(session_id: str) -> list[dict]:
    """Return the stored messages of a chat, oldest first."""
    try:
        client = _get_client()
        if client is None:
            return []
        return [json.loads(item) for item in client.lrange(_key(session_id), 0, -1)]
    except Exception as e:
        logger.warning(f"Chat memory could not be read: {type(e).__name__}")
        return []


def save_turn(session_id: str, question: str, answer: str) -> None:
    """Add one question and answer, and keep only the latest messages."""
    try:
        client = _get_client()
        if client is None:
            return
        key = _key(session_id)
        pipe = client.pipeline()
        pipe.rpush(
            key,
            json.dumps({"role": "user", "content": question[:MAX_CHARS]}),
            json.dumps({"role": "assistant", "content": answer[:MAX_CHARS]}),
        )
        pipe.ltrim(key, -MAX_MESSAGES, -1)
        pipe.expire(key, TTL_SECONDS)
        pipe.execute()
    except Exception as e:
        logger.warning(f"Chat memory could not be saved: {type(e).__name__}")
