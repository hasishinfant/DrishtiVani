"""Standalone FastAPI OCR service powered by Hugging Face PaddleOCR weights."""

from __future__ import annotations

import base64
import io
import os
import re
import threading
import time
from pathlib import Path
from typing import Any, Literal

os.environ.setdefault("PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK", "True")

import numpy as np
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image
from pydantic import BaseModel, Field

from download_models import DET_MODEL_REPO, DEFAULT_MODELS_ROOT, REC_MODEL_REPOS, model_local_dir

SupportedOcrLanguage = Literal["en-IN", "hi-IN", "ta-IN", "kn-IN"]

DET_MODEL_NAME = "PP-OCRv5_mobile_det"
REC_MODEL_NAMES: dict[SupportedOcrLanguage, str] = {
    "en-IN": "en_PP-OCRv5_mobile_rec",
    "hi-IN": "devanagari_PP-OCRv5_mobile_rec",
    "ta-IN": "ta_PP-OCRv5_mobile_rec",
    "kn-IN": "ka_PP-OCRv3_mobile_rec",
}

READABILITY_CONFIDENCE_THRESHOLD = 0.65
MAX_IMAGE_WIDTH = 1024

_pipeline_lock = threading.Lock()
_pipelines: dict[SupportedOcrLanguage, Any] = {}


class OcrLineOut(BaseModel):
    text: str
    confidence: float
    bbox: list[list[float]]
    readable: bool


class OcrUnreadableRegionOut(BaseModel):
    text: str
    confidence: float
    bbox: list[list[float]]
    reason: Literal["low_confidence", "empty_text"]


class OcrResponse(BaseModel):
    text: str
    lines: list[OcrLineOut]
    bounding_boxes: list[list[list[float]]]
    recognition_confidence: float
    selected_language: SupportedOcrLanguage
    detection_model: str
    recognition_model: str
    unreadable_regions: list[OcrUnreadableRegionOut]
    image_width: int
    image_height: int
    latency_ms: float


class OcrJsonRequest(BaseModel):
    image_base64: str = Field(min_length=20)
    language: SupportedOcrLanguage = "en-IN"


def _get_pipeline(language: SupportedOcrLanguage) -> Any:
    with _pipeline_lock:
        if language in _pipelines:
            return _pipelines[language]

        from paddleocr import PaddleOCR

        det_dir = model_local_dir(DET_MODEL_REPO, DEFAULT_MODELS_ROOT)
        rec_repo = REC_MODEL_REPOS[language]
        rec_name = REC_MODEL_NAMES[language]
        rec_dir = model_local_dir(rec_repo, DEFAULT_MODELS_ROOT)

        if not det_dir.exists() or not rec_dir.exists():
            raise HTTPException(
                status_code=503,
                detail=(
                    f"OCR weights missing for {language}. "
                    "Run `python download_models.py` inside ocr-service/ first."
                ),
            )

        pipeline = PaddleOCR(
            text_detection_model_name=DET_MODEL_NAME,
            text_detection_model_dir=str(det_dir),
            text_recognition_model_name=rec_name,
            text_recognition_model_dir=str(rec_dir),
            use_doc_orientation_classify=False,
            use_doc_unwarping=False,
            use_textline_orientation=False,
        )
        _pipelines[language] = pipeline
        return pipeline


def _decode_image_bytes(raw_bytes: bytes) -> tuple[np.ndarray, int, int]:
    """Decode image strictly in memory without persisting raw camera frames."""
    try:
        pil_img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid image payload: {exc}") from exc

    width, height = pil_img.size
    if width > MAX_IMAGE_WIDTH:
        scale = MAX_IMAGE_WIDTH / float(width)
        new_size = (MAX_IMAGE_WIDTH, max(1, int(round(height * scale))))
        pil_img = pil_img.resize(new_size, Image.Resampling.BILINEAR)
        width, height = pil_img.size

    rgb_arr = np.asarray(pil_img)
    bgr_arr = rgb_arr[:, :, ::-1].copy()
    return bgr_arr, width, height


def _decode_base64_image(data_str: str) -> bytes:
    cleaned = re.sub(r"^data:image/[a-zA-Z0-9.+-]+;base64,", "", data_str.strip())
    try:
        return base64.b64decode(cleaned, validate=False)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Malformed base64 image string") from exc


def _to_bbox_points(poly: Any) -> list[list[float]]:
    if hasattr(poly, "tolist"):
        poly = poly.tolist()
    return [[float(pt[0]), float(pt[1])] for pt in poly]


def run_ocr_inference(raw_bytes: bytes, language: SupportedOcrLanguage) -> OcrResponse:
    t0 = time.perf_counter()
    bgr_arr, width, height = _decode_image_bytes(raw_bytes)
    pipeline = _get_pipeline(language)

    results = list(pipeline.predict(bgr_arr))
    lines: list[OcrLineOut] = []
    bounding_boxes: list[list[list[float]]] = []
    unreadable_regions: list[OcrUnreadableRegionOut] = []

    if results:
        res = results[0]
        rec_texts = list(res.get("rec_texts") or [])
        rec_scores = list(res.get("rec_scores") or [])
        polys = list(res.get("rec_polys") or res.get("dt_polys") or [])

        for idx, poly in enumerate(polys):
            bbox = _to_bbox_points(poly)
            txt = str(rec_texts[idx]).strip() if idx < len(rec_texts) else ""
            conf = float(rec_scores[idx]) if idx < len(rec_scores) else 0.0
            conf = max(0.0, min(1.0, conf))

            if not txt:
                unreadable_regions.append(
                    OcrUnreadableRegionOut(
                        text="",
                        confidence=conf,
                        bbox=bbox,
                        reason="empty_text",
                    )
                )
                lines.append(OcrLineOut(text="", confidence=conf, bbox=bbox, readable=False))
                bounding_boxes.append(bbox)
                continue

            is_readable = conf >= READABILITY_CONFIDENCE_THRESHOLD
            if not is_readable:
                unreadable_regions.append(
                    OcrUnreadableRegionOut(
                        text=txt,
                        confidence=conf,
                        bbox=bbox,
                        reason="low_confidence",
                    )
                )

            lines.append(OcrLineOut(text=txt, confidence=conf, bbox=bbox, readable=is_readable))
            bounding_boxes.append(bbox)

    readable_texts = [ln.text for ln in lines if ln.readable and ln.text]
    all_texts = readable_texts if readable_texts else [ln.text for ln in lines if ln.text]
    avg_conf = (
        sum(ln.confidence for ln in lines) / len(lines) if len(lines) > 0 else 0.0
    )
    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    return OcrResponse(
        text="\n".join(all_texts),
        lines=lines,
        bounding_boxes=bounding_boxes,
        recognition_confidence=round(avg_conf, 4),
        selected_language=language,
        detection_model=DET_MODEL_NAME,
        recognition_model=REC_MODEL_NAMES[language],
        unreadable_regions=unreadable_regions,
        image_width=width,
        image_height=height,
        latency_ms=latency_ms,
    )


app = FastAPI(title="DrishtiVani PaddleOCR Service", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


def _preload_pipelines() -> None:
    """Warm the OCR pipelines listed in OCR_PRELOAD (e.g. "en-IN,kn-IN") so the first request is fast."""
    for raw in os.environ.get("OCR_PRELOAD", "en-IN").split(","):
        lang = raw.strip()
        if lang not in REC_MODEL_NAMES:
            continue
        try:
            t0 = time.perf_counter()
            pipeline = _get_pipeline(lang)  # type: ignore[arg-type]
            # One tiny inference initialises the runtime kernels as well as the weights
            list(pipeline.predict(np.full((64, 256, 3), 255, dtype=np.uint8)))
            print(f"[warmup] {lang} ready in {time.perf_counter() - t0:.1f}s", flush=True)
        except Exception as exc:  # warm-up must never stop the server from starting
            print(f"[warmup] {lang} failed: {exc}", flush=True)


@app.on_event("startup")
def _start_warmup() -> None:
    threading.Thread(target=_preload_pipelines, daemon=True).start()


@app.get("/health")
def health() -> dict[str, Any]:
    det_ready = model_local_dir(DET_MODEL_REPO, DEFAULT_MODELS_ROOT).exists()
    rec_ready = {
        lang: model_local_dir(repo, DEFAULT_MODELS_ROOT).exists()
        for lang, repo in REC_MODEL_REPOS.items()
    }
    return {
        "ok": det_ready and all(rec_ready.values()),
        "detection_model": DET_MODEL_NAME,
        "recognition_models": REC_MODEL_NAMES,
        "weights_present": {"det": det_ready, **rec_ready},
    }


@app.post("/ocr", response_model=OcrResponse)
async def ocr_endpoint(request: Request) -> OcrResponse:
    content_type = request.headers.get("content-type", "").lower()

    if "multipart/form-data" in content_type:
        form = await request.form()
        upload = form.get("file")
        if upload is None or isinstance(upload, str):
            raise HTTPException(status_code=400, detail='Multipart field "file" is required')
        raw_lang = str(form.get("language") or "en-IN")
        if raw_lang not in REC_MODEL_NAMES:
            raise HTTPException(status_code=400, detail=f"Unsupported language: {raw_lang}")
        raw_bytes = await upload.read()
        return run_ocr_inference(raw_bytes, raw_lang)  # type: ignore[arg-type]

    try:
        payload = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Expected JSON or multipart/form-data") from exc

    parsed = OcrJsonRequest.model_validate(payload)
    raw_bytes = _decode_base64_image(parsed.image_base64)
    return run_ocr_inference(raw_bytes, parsed.language)
