# DrishtiVani — A Voice-First Health Companion for India's Elders

DrishtiVani helps older Indian adults (60+) see, understand, and remember their existing healthcare instructions using real-time Sarvam streaming speech recognition, a rolling rear-camera frame buffer with local Hugging Face **PaddleOCR** printed-text detection/recognition, Google Gemini 3.8 Flash structured interpretation, deterministic TypeScript verification, and Sarvam Bulbul v4 Flash voice output.

> **Clinical Safety Boundary:** DrishtiVani never diagnoses conditions, prescribes medicines, alters schedules, approves brand substitutions, or identifies loose pills by appearance. Neither OCR confidence nor LLM output is treated as proof of medical safety: if PaddleOCR and Gemini disagree on medicine name, active ingredient, strength, formulation, or expiry—or if instructions are handwritten—DrishtiVani returns **Unable to Verify / Human Verification Required** and never guesses or auto-corrects.

---

## Architecture & Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, AudioWorklet (`public/pcm16-worklet.js`), live camera bounding-box OCR overlay (`src/components/OcrOverlay.tsx`), packaged for Android via **Capacitor** (`@capacitor/core`, `@capacitor/android`, `@capacitor/local-notifications`).
- **Local Storage:** **Dexie.js** (IndexedDB) storing *only* confirmed prescriptions, confirmed medication reminders, and user preferences (`language`, `keytermsConsent`, `voiceByLanguage`). Raw camera frames and audio are **never persisted**.
- **OCR Service (Python FastAPI, [`ocr-service/app.py`](./ocr-service/app.py)):**
  - Runs local inference (not Cloudflare Workers or paid Hugging Face Inference API) using official Hugging Face model weights downloaded via [`ocr-service/download_models.py`](./ocr-service/download_models.py):
    - Text Detection: `PaddlePaddle/PP-OCRv5_mobile_det`
    - Recognition (`en-IN`): `PaddlePaddle/en_PP-OCRv5_mobile_rec`
    - Recognition (`hi-IN`): `PaddlePaddle/devanagari_PP-OCRv5_mobile_rec`
    - Recognition (`ta-IN`): `PaddlePaddle/ta_PP-OCRv5_mobile_rec`
    - Recognition (`kn-IN`): `PaddlePaddle/ka_PP-OCRv3_mobile_rec`
  - Exposes `POST /ocr` (JSON `{ image_base64, language }` or `multipart/form-data`) returning recognized `text`, `lines` (with `bbox` and per-line `confidence`), `bounding_boxes`, `recognition_confidence`, `selected_language`, `unreadable_regions`, and `latency_ms`.
- **Cloudflare Worker + Hono ([`worker/src/index.ts`](./worker/src/index.ts)):**
  - `GET /api/sarvam/stt` → Bidirectional WebSocket proxy to **Sarvam Saaras v4 Realtime** (`model=saaras:v4`, `mode=codemix`, `stream_type=fast`, `endpointing=vad`, `encoding=linear16`, `sample_rate=16000`, `language_code=auto` or selected locale, consented `keyterms` max 50 / 64 chars).
  - `POST /api/analyze` (and `/api/extract`) → **Google Gemini 3.8 Flash** (`gemini-3.8-flash`, `temperature: 0`, `responseMimeType: "application/json"`, `responseJsonSchema`, Zod-validated), cross-checking PaddleOCR hints against the original selected camera frames.
  - `POST /api/verify` → Deterministic TypeScript verification + OCR-vs-Gemini disagreement check ([`shared/verifyEngine.ts`](./shared/verifyEngine.ts)).
  - `POST /api/tts` & `GET /api/tts/voices` → **Sarvam Bulbul v4 Flash** (`model: "bulbul:v4-flash"`, `pace: 0.85`, `output_audio_codec: "mp3"`, language-specific v4 speakers: `chaitra_kn_conversation`, `gokul_ta_narration`, `ritu_hi_medical`, `ritu_en_medical`).

---

## Local Setup & Hugging Face Model Download

1. **Install Node dependencies:**
   ```bash
   npm install
   ```

2. **Set up the Python PaddleOCR service & download Hugging Face weights:**
   ```bash
   uv venv ocr-service/.venv --python 3.12
   uv pip install --python ocr-service/.venv/bin/python -r ocr-service/requirements.txt
   ocr-service/.venv/bin/python ocr-service/download_models.py
   ```
   *(If `uv` is not installed, use `python3 -m venv ocr-service/.venv && ocr-service/.venv/bin/pip install -r ocr-service/requirements.txt`.)*

3. **Configure Worker secrets in `worker/.dev.vars` (git-ignored):**
   ```ini
   GEMINI_API_KEY=your_google_gemini_api_key
   SARVAM_API_KEY=your_sarvam_api_key
   ```

4. **Run all three local services together:**
   - Terminal 1 (PaddleOCR FastAPI on `http://127.0.0.1:8000`): `npm run dev:ocr`
   - Terminal 2 (Cloudflare Worker on `http://127.0.0.1:8787`): `npm run dev:worker`
   - Terminal 3 (Vite frontend on `http://127.0.0.1:5173`, proxying `/api/*` and `/ocr`): `npm run dev`

---

## Observed PaddleOCR Latency Measurements (Local CPU, Apple Silicon)

Measured via `npm run test:ocr` on 720×260 synthetic healthcare document images (steady-state warmed pipeline):

| Locale | Recognition Model | Observed Latency (ms) | Avg Confidence |
| --- | --- | --- | --- |
| `en-IN` | `en_PP-OCRv5_mobile_rec` | 622.17 ms | 0.9998 |
| `hi-IN` | `devanagari_PP-OCRv5_mobile_rec` | 536.75 ms | 0.9574 |
| `ta-IN` | `ta_PP-OCRv5_mobile_rec` | 773.69 ms | 0.9520 |
| `kn-IN` | `ka_PP-OCRv3_mobile_rec` | 316.33 ms | 0.9320 |

---

## Automated Test Suites

```bash
npm run typecheck
npm run build
npm run test:unit
npm run test:rtl
npm run test:ocr
npm run test:e2e
```

---

## Cloudflare Worker Production Secrets & Capacitor Android

Deploy Worker secrets:
```bash
npx wrangler secret put GEMINI_API_KEY --config worker/wrangler.toml
npx wrangler secret put SARVAM_API_KEY --config worker/wrangler.toml
npm run worker:deploy
```

Sync & open Android project:
```bash
npm run cap:sync
npx cap open android
```
