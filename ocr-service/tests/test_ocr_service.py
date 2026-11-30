"""Pytest integration & latency tests for DrishtiVani PaddleOCR FastAPI service across en-IN, hi-IN, ta-IN, kn-IN."""

from __future__ import annotations

import base64
import io
import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFont

SERVICE_DIR = Path(__file__).resolve().parents[1]
if str(SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(SERVICE_DIR))

from app import app  # noqa: E402

client = TestClient(app)

FONT_CANDIDATES: dict[str, list[str]] = {
    "en-IN": [
        "/System/Library/Fonts/Helvetica.ttc",
        "/System/Library/Fonts/Supplemental/Arial.ttf",
    ],
    "hi-IN": [
        "/System/Library/Fonts/Kohinoor.ttc",
        "/System/Library/Fonts/Supplemental/Devanagari Sangam MN.ttc",
    ],
    "ta-IN": [
        "/System/Library/Fonts/Supplemental/Tamil MN.ttc",
        "/System/Library/Fonts/Supplemental/Tamil Sangam MN.ttc",
    ],
    "kn-IN": [
        "/System/Library/Fonts/NotoSansKannada.ttc",
        "/System/Library/Fonts/Supplemental/Kannada MN.ttc",
    ],
}

SAMPLE_LINES: dict[str, tuple[str, str]] = {
    "en-IN": ("Glycomet-SR 500 mg", "EXP 08/2027"),
    "hi-IN": ("ग्लाइकोमेट 500", "दवा रात को लें"),
    "ta-IN": ("மருந்து 500 மி.கி", "இரவு உணவுக்குப் பின்"),
    "kn-IN": ("ಔಷಧಿ 500 ಮಿಗ್ರಾಂ", "ರಾತ್ರಿ ಊಟದ ನಂತರ"),
}


def _load_font(language: str, size: int = 38) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for path in FONT_CANDIDATES[language]:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size=size)
            except Exception:
                continue
    return ImageFont.load_default()


def _make_sample_document_bytes(language: str) -> bytes:
    img = Image.new("RGB", (720, 260), color=(248, 250, 252))
    draw = ImageDraw.Draw(img)
    font = _load_font(language, size=40)
    line1, line2 = SAMPLE_LINES[language]
    draw.text((36, 48), line1, fill=(15, 23, 42), font=font)
    draw.text((36, 138), line2, fill=(15, 23, 42), font=font)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=90)
    return buf.getvalue()


def test_health_reports_all_four_models_ready() -> None:
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["ok"] is True
    assert data["detection_model"] == "PP-OCRv5_mobile_det"
    assert data["recognition_models"] == {
        "en-IN": "en_PP-OCRv5_mobile_rec",
        "hi-IN": "devanagari_PP-OCRv5_mobile_rec",
        "ta-IN": "ta_PP-OCRv5_mobile_rec",
        "kn-IN": "ka_PP-OCRv3_mobile_rec",
    }


@pytest.mark.parametrize(
    ("language", "expected_rec_model"),
    [
        ("en-IN", "en_PP-OCRv5_mobile_rec"),
        ("hi-IN", "devanagari_PP-OCRv5_mobile_rec"),
        ("ta-IN", "ta_PP-OCRv5_mobile_rec"),
        ("kn-IN", "ka_PP-OCRv3_mobile_rec"),
    ],
)
def test_ocr_all_four_languages_and_measure_latency(
    language: str, expected_rec_model: str
) -> None:
    img_bytes = _make_sample_document_bytes(language)
    b64 = base64.b64encode(img_bytes).decode("ascii")

    # Warmup call + measured call so we capture steady-state CPU inference latency
    warmup = client.post("/ocr", json={"image_base64": b64, "language": language})
    assert warmup.status_code == 200

    resp = client.post("/ocr", json={"image_base64": b64, "language": language})
    assert resp.status_code == 200
    body = resp.json()

    assert body["selected_language"] == language
    assert body["detection_model"] == "PP-OCRv5_mobile_det"
    assert body["recognition_model"] == expected_rec_model
    assert len(body["bounding_boxes"]) >= 1
    assert len(body["lines"]) >= 1
    assert body["recognition_confidence"] > 0.5
    assert body["text"].strip() != ""
    assert body["latency_ms"] > 0

    print(
        f"\n[OCR BENCHMARK] lang={language} model={expected_rec_model} "
        f"latency_ms={body['latency_ms']} conf={body['recognition_confidence']} "
        f"text={body['text']!r}"
    )


def test_ocr_multipart_upload_and_blank_image_unreadable_behavior() -> None:
    # Blank white image should return zero readable lines without crashing
    blank = Image.new("RGB", (320, 120), color=(255, 255, 255))
    buf = io.BytesIO()
    blank.save(buf, format="JPEG")
    resp = client.post(
        "/ocr",
        files={"file": ("blank.jpg", buf.getvalue(), "image/jpeg")},
        data={"language": "en-IN"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["text"] == ""
    assert body["lines"] == []
