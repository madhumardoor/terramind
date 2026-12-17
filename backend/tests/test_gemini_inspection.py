"""Gemini inspection tests. Replies are simulated, so no API calls are made."""

import io
import json

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image

from app.api import manufacturing
from app.modules.manufacturing import gemini_inspector as gi

app = FastAPI()
app.include_router(manufacturing.router)
client = TestClient(app)


@pytest.fixture(autouse=True)
def gemini_engine(monkeypatch):
    monkeypatch.setenv("INSPECTION_ENGINE", "gemini")
    monkeypatch.setenv("ENABLE_INSPECTION", "false")
    monkeypatch.setattr(gi.settings, "gemini_api_key", "test-key")
    manufacturing._recent.clear()
    yield
    manufacturing._recent.clear()


def picture(size=(300, 200), fmt="PNG") -> bytes:
    buffer = io.BytesIO()
    Image.new("RGBA", size, (120, 120, 120, 255)).save(buffer, format=fmt)
    return buffer.getvalue()


def reply(**changes) -> str:
    data = {"is_product": True, "image_quality": "good", "verdict": "pass",
            "summary": "A metal block.", "defects": []}
    data.update(changes)
    return json.dumps(data)


def post(monkeypatch, answer, contents=None):
    def fake(_jpeg):
        if isinstance(answer, Exception):
            raise answer
        return answer

    monkeypatch.setattr(gi, "_ask_gemini", fake)
    files = {"file": ("part.png", picture() if contents is None else contents, "image/png")}
    return client.post("/manufacturing/inspect", files=files)


def test_pass(monkeypatch):
    assert post(monkeypatch, reply()).json()["label"] == "NORMAL"


def test_defect_in_code_fence(monkeypatch):
    crack = {"type": "crack", "location": "centre", "severity": "critical"}
    body = post(monkeypatch, "```json\n" + reply(verdict="defective", defects=[crack]) + "\n```").json()
    assert body["label"] == "DEFECTIVE" and body["risk_level"] == "CRITICAL"


@pytest.mark.parametrize("changes", [
    {"is_product": False},
    {"image_quality": "poor"},
    {"verdict": "unsure"},
    {"defects": [{"type": "scratch"}]},
])
def test_doubt_is_never_a_pass(monkeypatch, changes):
    body = post(monkeypatch, reply(**changes)).json()
    assert body["label"] == "UNCERTAIN" and body["is_defective"] is None


@pytest.mark.parametrize("answer", ["", "Looks fine to me", "{broken}", '{"verdict": "ok"}'])
def test_unreadable_reply(monkeypatch, answer):
    assert post(monkeypatch, answer).status_code == 502


@pytest.mark.parametrize("error,status", [
    (RuntimeError("429 RESOURCE_EXHAUSTED"), 503),
    (TimeoutError("timed out"), 503),
    (ValueError("secret detail"), 502),
])
def test_service_errors(monkeypatch, error, status):
    response = post(monkeypatch, error)
    assert response.status_code == status and "secret" not in response.text


@pytest.mark.parametrize("contents,status", [
    (b"", 422),
    (b"not an image", 422),
    (picture((20, 20)), 422),
    (picture((6000, 5000)), 413),
    (b"0" * (gi.MAX_BYTES + 1), 413),
], ids=["empty", "damaged", "tiny", "too-many-pixels", "too-big"])
def test_bad_images(monkeypatch, contents, status):
    assert post(monkeypatch, reply(), contents).status_code == status


def test_missing_key(monkeypatch):
    monkeypatch.setattr(gi.settings, "gemini_api_key", "")
    assert post(monkeypatch, reply()).status_code == 503


def test_rate_limit(monkeypatch):
    codes = [post(monkeypatch, reply()).status_code for _ in range(11)]
    assert codes[-2:] == [200, 429]


def test_health():
    assert client.get("/manufacturing/health").json()["engine"] == "gemini"
