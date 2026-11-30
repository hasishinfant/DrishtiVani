# DrishtiVani — See. Understand. Remember.

> A voice-first app for Indian elders: point your phone at a medicine strip, ask in Kannada, Tamil, Hindi or English, and hear whether it's the right medicine, at the right strength, for right now.

**Point your phone at a medicine strip and ask in your language: "Is this the medicine my doctor prescribed?"**

🔗 **Live demo:** https://drishtivani.drishtivani.workers.dev — open it, pick a language, and tap any of the 6 sample strips (no real medicine needed). Or tap **Use my camera (live)** and hold up a strip.

## The problem
Older adults with weak near vision cannot read the tiny print on shiny medicine strips. Pharmacies often hand over a **different brand** than the one on the prescription, strips get cut, and family is not always there to check. A wrong strength or an expired strip can go unnoticed.

## What DrishtiVani does
Hold the strip to the camera and speak in **Kannada, Tamil, Hindi or English**. No typing, no shutter button. It reads the label live and answers aloud:
- 🟢 **Matches your prescription**
- 🟠 **Same medicine, different brand:** confirm with your pharmacist
- 🔴 **Wrong strength or expired:** do not take
- 🔴 **Can't read it clearly:** unable to verify, ask a pharmacist

It also reads a prescription's written timing ("after dinner") and sets a reminder **only after the user says yes**.

## Core innovation
★ **Right medicine, right time (only in DrishtiVani).** Other apps ask *"is this medicine on my list?"* and would say yes to the morning blood-pressure tablet at 8 PM. DrishtiVani checks the strip in your hand **at the moment you take it** against the dose that is due: *"Stop. Amlopress 5 is your morning medicine, not your night medicine. Your night medicine is Glycomet-SR 500."* It is the hospital "right drug, right time" bedside check, brought home by voice, with no barcodes. It understands "1-0-1", twice daily and meal timings, and only runs when you ask about a time ("my night tablet", "can I take this now?"), so it never wrongly blocks a strip you are just checking.

1. **It checks, not just reads.** The printed composition (active ingredient, strength, SR/IR release type, expiry) is compared with the prescription the caregiver confirmed, so a different brand name cannot fool it.
2. **AI never decides safety.** Live on-camera OCR (PaddleOCR) and Gemini must agree, and fixed, unit-tested TypeScript rules give the verdict ([`shared/verifyEngine.ts`](./shared/verifyEngine.ts)). When the readers disagree or text is unclear, it says "Unable to verify" and never guesses or auto-corrects.
3. **Voice-first in 4 Indian languages.** Real-time streaming speech recognition (Sarvam Saaras v4) and natural Indian voices (Sarvam Bulbul v4), with barge-in.

## Try these 6 sample strips (synthetic, run through the real engine)
| Sample | Expected answer |
|---|---|
| Glycomet-SR 500 vs prescribed Glycomet-SR 500 | 🟢 Matches |
| ★ Amlopress 5 (morning BP tablet), asked "Is this my night tablet?" | 🔴 Not now: "your night medicine is Glycomet-SR 500" |
| Obimet SR 500 vs prescribed Glycomet-SR 500 | 🟠 Same medicine, different brand |
| Glycomet-SR **1000** vs prescribed 500 mg | 🔴 Wrong strength, do not take |
| Cut strip, expiry missing | 🔴 Unable to verify (never assumed safe) |
| Prescription "Telma 40, after dinner" | Asks to confirm an 8:00 PM reminder |

## Deployment
- **App + API gateway:** one Cloudflare Worker (static React app, Gemini + Sarvam proxy, deterministic `/api/verify`), so API keys never reach the browser.
- **Live OCR:** PaddleOCR FastAPI service ([`ocr-service/`](./ocr-service/), Docker image in [`ocr-service/Dockerfile`](./ocr-service/Dockerfile)). The Worker forwards same-origin `POST /ocr` to it via the `OCR_UPSTREAM_URL` secret, so the OCR host can change without rebuilding the app. For the hackathon it runs on the team's machine behind a Cloudflare tunnel (free Docker hosting with enough RAM for PaddleOCR was not available); when it is offline the app still works and falls back to Gemini-only reading.
- Public demo uses **synthetic documents only**. Do not upload real prescriptions: the free Gemini tier may use requests to improve Google's products.

---

## Technical overview

DrishtiVani helps older Indian adults (60+) see, understand, and remember their existing healthcare instructions using real-time Sarvam streaming speech recognition, a rolling rear-camera frame buffer with local Hugging Face **PaddleOCR** printed-text detection/recognition, Google Gemini (3.5 Flash-Lite on the free tier, configurable via `GEMINI_MODEL`) structured interpretation, deterministic TypeScript verification, and Sarvam Bulbul v4 Flash voice output.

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
