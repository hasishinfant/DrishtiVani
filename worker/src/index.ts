import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import {
  EXTRACTION_RESPONSE_JSON_SCHEMA,
  ExtractionResultSchema,
  ExtractRequestSchema,
  SupportedLanguageSchema,
  TtsRequestSchema,
  VerifyRequestSchema,
} from '../../shared/schemas.ts';
import type { OcrResult, SupportedLanguage, VoiceOption } from '../../shared/types.ts';
import { verifyDocument } from '../../shared/verifyEngine.ts';

export interface WorkerEnv {
  GEMINI_API_KEY?: string;
  SARVAM_API_KEY?: string;
  /** Optional override, e.g. a Flash-Lite model when the free-tier daily quota for Flash runs out. */
  GEMINI_MODEL?: string;
  /** Base URL of the PaddleOCR service (tunnel, Railway, etc.). Changeable via `wrangler secret put` without a rebuild. */
  OCR_UPSTREAM_URL?: string;
  ALLOWED_ORIGIN?: string;
}

const OCR_TIMEOUT_MS = 20_000;

const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
const GEMINI_TIMEOUT_MS = 25_000;

export function resolveGeminiModel(raw: string | undefined): string {
  const trimmed = raw?.trim() ?? '';
  // Only allow plain model IDs so the value can't alter the request URL path
  return /^[a-z0-9.-]+$/i.test(trimmed) ? trimmed : DEFAULT_GEMINI_MODEL;
}

interface CfWebSocket {
  readyState: number;
  accept(): void;
  send(data: string | ArrayBuffer | ArrayBufferView): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: 'message', listener: (ev: { data: unknown }) => void): void;
  addEventListener(
    type: 'close',
    listener: (ev: { code?: number; reason?: string }) => void,
  ): void;
  addEventListener(type: 'error', listener: () => void): void;
}

type CfWebSocketPairCtor = new () => { 0: CfWebSocket; 1: CfWebSocket };

/**
 * Valid Sarvam Bulbul v4 Flash language-specific default persona IDs.
 * Never use legacy v3 short names (e.g. "shubh"), which return HTTP 400 on bulbul:v4-flash.
 */
export const BULBUL_V4_SPEAKER_BY_LANGUAGE: Record<SupportedLanguage, string> = {
  'kn-IN': 'chaitra_kn_conversation',
  'ta-IN': 'gokul_ta_narration',
  'hi-IN': 'ritu_hi_medical',
  'en-IN': 'ritu_en_medical',
};

/**
 * Curated valid Bulbul v4 Flash persona voices per language for sample playback & voice selection.
 */
export const BULBUL_V4_VOICES_BY_LANGUAGE: Record<SupportedLanguage, VoiceOption[]> = {
  'kn-IN': [
    { id: 'chaitra_kn_conversation', label: 'Chaitra (Conversation)', style: 'Warm & clear' },
    { id: 'chaitra_kn_narration', label: 'Chaitra (Narration)', style: 'Steady reading' },
    { id: 'chetan_kn_conversation', label: 'Chetan (Conversation)', style: 'Calm male voice' },
    { id: 'suchitra_kn_narration', label: 'Suchitra (Narration)', style: 'Gentle pacing' },
  ],
  'ta-IN': [
    { id: 'gokul_ta_narration', label: 'Gokul (Narration)', style: 'Clear & steady' },
    { id: 'vijay_ta_narration', label: 'Vijay (Narration)', style: 'Formal reading' },
    { id: 'aravind_ta_ads', label: 'Aravind (Clear)', style: 'Crisp articulation' },
  ],
  'hi-IN': [
    { id: 'ritu_hi_medical', label: 'Ritu (Medical)', style: 'Healthcare & calm' },
    { id: 'kavya_hi_conversational', label: 'Kavya (Conversation)', style: 'Warm companion' },
    { id: 'roopa_hi_companion', label: 'Roopa (Companion)', style: 'Gentle & reassuring' },
    { id: 'shubh_hi_devotional', label: 'Shubh (Devotional)', style: 'Calm male voice' },
  ],
  'en-IN': [
    { id: 'ritu_en_medical', label: 'Ritu (Medical)', style: 'Healthcare & clear' },
    { id: 'ishita_en_medical', label: 'Ishita (Medical)', style: 'Clinical & steady' },
    { id: 'aparna_en_companion', label: 'Aparna (Companion)', style: 'Warm Indian English' },
    { id: 'simran_en_customer', label: 'Simran (Support)', style: 'Polite & crisp' },
  ],
};

const ALL_ALLOWED_V4_SPEAKERS = new Set(
  Object.values(BULBUL_V4_VOICES_BY_LANGUAGE).flatMap((list) => list.map((v) => v.id)),
);

const LANGUAGE_NAME_MAP: Record<SupportedLanguage, string> = {
  'kn-IN': 'Kannada (native Kannada script)',
  'ta-IN': 'Tamil (native Tamil script)',
  'hi-IN': 'Hindi (native Devanagari script)',
  'en-IN': 'simple Indian English',
};

export function sanitizeKeyterms(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim().replace(/\s+/g, ' ');
    if (!trimmed) continue;
    const bounded = trimmed.slice(0, 64);
    const key = bounded.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(bounded);
    if (cleaned.length >= 50) break;
  }
  return cleaned;
}

export function buildSarvamRealtimeSttUrl(params: {
  languageCode: string;
  keyterms: string[];
}): string {
  const langParsed = SupportedLanguageSchema.safeParse(params.languageCode);
  const resolvedLang =
    params.languageCode === 'auto'
      ? 'auto'
      : langParsed.success
        ? langParsed.data
        : 'auto';

  const url = new URL('https://api.sarvam.ai/speech-to-text-realtime/ws');
  url.searchParams.set('model', 'saaras:v4');
  url.searchParams.set('mode', 'codemix');
  url.searchParams.set('stream_type', 'fast');
  url.searchParams.set('endpointing', 'vad');
  url.searchParams.set('encoding', 'linear16');
  url.searchParams.set('sample_rate', '16000');
  url.searchParams.set('language_code', resolvedLang);

  const safeTerms = sanitizeKeyterms(params.keyterms);
  if (safeTerms.length > 0) {
    url.searchParams.set('keyterms', JSON.stringify(safeTerms));
  }
  return url.toString();
}

function parseBase64Frame(frame: string): { mimeType: string; data: string } {
  const match = frame.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { mimeType: 'image/jpeg', data: frame };
}

function buildExtractionPrompt(
  language: SupportedLanguage,
  question: string,
  ocrResults?: OcrResult[],
): string {
  const langLabel = LANGUAGE_NAME_MAP[language];
  const ocrContext =
    ocrResults && ocrResults.length > 0
      ? [
          'ADVISORY PADDLEOCR PRINTED-TEXT HINTS (cross-check strictly against the source images; never trust OCR confidence as medical proof):',
          ...ocrResults.map((res, i) => {
            const linesSummary = res.lines
              .map((l) => `  - "${l.text}" (conf: ${l.confidence.toFixed(2)}, readable: ${l.readable})`)
              .join('\n');
            return `Frame ${i + 1} (${res.recognition_model}, unreadable_regions=${res.unreadable_regions.length}):\n${linesSummary || '  (no lines detected)'}`;
          }),
        ].join('\n')
      : '';

  return [
    'You are extracting printed text from camera frames of an Indian healthcare document (medicine blister strip, doctor prescription, or lab report) for an older adult.',
    'STRICT SAFETY RULES:',
    '1. Extract ONLY text that is visibly printed in the images. NEVER guess, extrapolate, or invent expiry dates, strength, active ingredients, or dosage schedules.',
    '2. Cross-check any OCR hints against the source images directly. If the image is unclear or disagrees with OCR, report the field as "unclear" or "missing" rather than auto-correcting.',
    '3. If any field is blurry, obscured by foil glare, cut off (e.g. cut strip missing expiry date), or absent, set that field to null and mark its entry in field_readability as "unclear" or "missing" and include its name in missing_fields.',
    '4. If prescription instructions are handwritten rather than clearly printed, set is_handwritten_instructions to true (human verification is required).',
    '5. Do NOT diagnose conditions, prescribe medicines, or recommend substituting brands.',
    '6. For lab reports, copy printed_reference_range and value verbatim and classify status only relative to the printed range.',
    `7. Write plain_explanation_native_script in ${langLabel} in calm, short sentences suitable for an elder listening aloud.`,
    ocrContext,
    question.trim()
      ? `The elder asked: "${question.trim()}". Address their question based strictly on visible text without giving medical advice.`
      : 'Summarize what is visibly printed on the document.',
  ]
    .filter(Boolean)
    .join('\n');
}

async function handleGeminiAnalyze(c: Context<{ Bindings: WorkerEnv }>) {
  const apiKey = c.env?.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return c.json(
      { error: 'GEMINI_API_KEY secret is not configured', code: 'MISSING_SECRETS' },
      503,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body', code: 'INVALID_REQUEST' }, 400);
  }

  const reqParsed = ExtractRequestSchema.safeParse(rawBody);
  if (!reqParsed.success) {
    return c.json(
      {
        error: 'Invalid extraction request payload',
        code: 'INVALID_REQUEST',
        details: reqParsed.error.flatten(),
      },
      400,
    );
  }

  const { frames, question, language, ocr_results } = reqParsed.data;
  const parts = [
    { text: buildExtractionPrompt(language, question, ocr_results) },
    ...frames.map((frame) => {
      const parsed = parseBase64Frame(frame);
      return {
        inlineData: {
          mimeType: parsed.mimeType,
          data: parsed.data,
        },
      };
    }),
  ];

  try {
    const model = resolveGeminiModel(c.env?.GEMINI_MODEL);
    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature: 0,
            responseMimeType: 'application/json',
            responseJsonSchema: EXTRACTION_RESPONSE_JSON_SCHEMA,
          },
        }),
        // Free-tier models can hang under load; never leave the elder waiting indefinitely
        signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      },
    );

    if (upstream.status === 429) {
      return c.json({ error: 'Gemini API quota exhausted', code: 'QUOTA_EXHAUSTED' }, 429);
    }

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => '');
      return c.json(
        {
          error: 'Gemini extraction request failed',
          code: 'PROVIDER_ERROR',
          status: upstream.status,
          detail: detail.slice(0, 300),
        },
        502,
      );
    }

    const geminiJson = (await upstream.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
    };
    // Skip any thought-summary parts; the JSON answer is the first non-thought text part
    const rawText = geminiJson.candidates?.[0]?.content?.parts?.find(
      (part) => !part.thought && typeof part.text === 'string' && part.text.trim() !== '',
    )?.text;
    if (!rawText) {
      return c.json(
        { error: 'Empty response from Gemini model', code: 'EMPTY_MODEL_RESPONSE' },
        422,
      );
    }

    let extractedObj: unknown;
    try {
      extractedObj = JSON.parse(rawText);
    } catch {
      return c.json({ error: 'Model returned malformed JSON', code: 'MALFORMED_JSON' }, 422);
    }

    const validated = ExtractionResultSchema.safeParse(extractedObj);
    if (!validated.success) {
      return c.json(
        {
          error: 'Model output failed safety schema validation',
          code: 'SCHEMA_VALIDATION_FAILED',
          details: validated.error.flatten(),
        },
        422,
      );
    }

    return c.json(validated.data);
  } catch (err) {
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      return c.json(
        {
          error: 'The label reader took too long to respond. Please try again in a moment.',
          code: 'UPSTREAM_TIMEOUT',
        },
        504,
      );
    }
    return c.json({ error: 'Network error reaching Gemini API', code: 'UPSTREAM_UNREACHABLE' }, 502);
  }
}

export function createWorkerApp() {
  const app = new Hono<{ Bindings: WorkerEnv }>();

  app.use(
    '/api/*',
    cors({
      origin: '*',
      allowMethods: ['GET', 'POST', 'OPTIONS'],
      allowHeaders: ['Content-Type'],
    }),
  );

  app.get('/api/health', (c) => {
    const hasGemini = Boolean(c.env?.GEMINI_API_KEY?.trim());
    const hasSarvam = Boolean(c.env?.SARVAM_API_KEY?.trim());
    return c.json({
      ok: true,
      mode: hasGemini && hasSarvam ? 'live' : 'demo_only',
      hasGemini,
      hasSarvam,
      hasOcr: Boolean(c.env?.OCR_UPSTREAM_URL?.trim()),
    });
  });

  /**
   * Same-origin pass-through to the PaddleOCR service so the browser never needs its address.
   * The body is streamed through untouched; nothing is stored.
   */
  app.post('/ocr', async (c) => {
    const upstreamBase = c.env?.OCR_UPSTREAM_URL?.trim().replace(/\/$/, '');
    if (!upstreamBase || !/^https?:\/\//i.test(upstreamBase)) {
      return c.json({ error: 'OCR service is not configured', code: 'OCR_UNAVAILABLE' }, 503);
    }
    try {
      const upstream = await fetch(`${upstreamBase}/ocr`, {
        method: 'POST',
        headers: { 'Content-Type': c.req.header('Content-Type') ?? 'application/json' },
        body: c.req.raw.body,
        signal: AbortSignal.timeout(OCR_TIMEOUT_MS),
      });
      return new Response(upstream.body, {
        status: upstream.status,
        headers: { 'Content-Type': upstream.headers.get('Content-Type') ?? 'application/json' },
      });
    } catch {
      return c.json({ error: 'OCR service unreachable', code: 'OCR_UNAVAILABLE' }, 502);
    }
  });

  app.get('/api/tts/voices', (c) => {
    return c.json({
      defaults: BULBUL_V4_SPEAKER_BY_LANGUAGE,
      voices: BULBUL_V4_VOICES_BY_LANGUAGE,
    });
  });

  /**
   * Bidirectional WebSocket proxy to Sarvam Saaras v4 Realtime STT.
   * Keeps SARVAM_API_KEY inside Worker secrets; streams 16 kHz mono PCM16 audio_input events.
   */
  app.get('/api/sarvam/stt', async (c) => {
    const upgradeHeader = c.req.header('Upgrade');
    if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
      return c.text('Expected Upgrade: websocket', 426);
    }

    const apiKey = c.env?.SARVAM_API_KEY?.trim();
    if (!apiKey) {
      return c.json(
        { error: 'SARVAM_API_KEY secret is not configured', code: 'MISSING_SECRETS' },
        503,
      );
    }

    const reqUrl = new URL(c.req.url);
    const languageCode = reqUrl.searchParams.get('language_code') ?? 'auto';
    let keyterms: string[] = [];
    const rawKeyterms = reqUrl.searchParams.get('keyterms');
    if (rawKeyterms) {
      try {
        keyterms = sanitizeKeyterms(JSON.parse(rawKeyterms));
      } catch {
        return c.json({ error: 'Invalid keyterms query JSON', code: 'INVALID_KEYTERMS' }, 400);
      }
    }

    const upstreamUrl = buildSarvamRealtimeSttUrl({ languageCode, keyterms });

    let upstreamResp: Response;
    try {
      upstreamResp = await fetch(upstreamUrl, {
        headers: {
          Upgrade: 'websocket',
          Connection: 'Upgrade',
          'API-SUBSCRIPTION-KEY': apiKey,
        },
      });
    } catch {
      return c.json(
        { error: 'Unable to reach Sarvam Realtime STT upstream', code: 'UPSTREAM_UNREACHABLE' },
        502,
      );
    }

    const upstreamWs = (upstreamResp as unknown as { webSocket?: CfWebSocket }).webSocket;
    if (upstreamResp.status !== 101 || !upstreamWs) {
      return c.json(
        {
          error: 'Sarvam Realtime STT rejected WebSocket upgrade',
          code: upstreamResp.status === 429 ? 'QUOTA_EXHAUSTED' : 'PROVIDER_ERROR',
          status: upstreamResp.status,
        },
        upstreamResp.status === 429 ? 429 : 502,
      );
    }

    const PairCtor = (globalThis as unknown as { WebSocketPair: CfWebSocketPairCtor })
      .WebSocketPair;
    const pair = new PairCtor();
    const clientWs = pair[0];
    const serverWs = pair[1];

    serverWs.accept();
    upstreamWs.accept();

    serverWs.addEventListener('message', (event) => {
      try {
        if (upstreamWs.readyState === 1) {
          upstreamWs.send(event.data as string | ArrayBuffer);
        }
      } catch {
        try {
          serverWs.close(1011, 'Upstream send failed');
        } catch {
          // ignore
        }
      }
    });

    upstreamWs.addEventListener('message', (event) => {
      try {
        if (serverWs.readyState === 1) {
          serverWs.send(event.data as string | ArrayBuffer);
        }
      } catch {
        try {
          upstreamWs.close(1011, 'Client send failed');
        } catch {
          // ignore
        }
      }
    });

    const closeBoth = (code = 1000, reason = 'Session closed') => {
      const safeReason = reason.slice(0, 120);
      try {
        if (serverWs.readyState === 1) serverWs.close(code, safeReason);
      } catch {
        // ignore
      }
      try {
        if (upstreamWs.readyState === 1) upstreamWs.close(code, safeReason);
      } catch {
        // ignore
      }
    };

    serverWs.addEventListener('close', (ev) => closeBoth(ev.code || 1000, ev.reason || 'Client closed'));
    serverWs.addEventListener('error', () => closeBoth(1011, 'Client WebSocket error'));
    upstreamWs.addEventListener('close', (ev) =>
      closeBoth(ev.code || 1000, ev.reason || 'Upstream closed'),
    );
    upstreamWs.addEventListener('error', () => closeBoth(1011, 'Upstream WebSocket error'));

    return new Response(null, {
      status: 101,
      webSocket: clientWs,
    } as unknown as ResponseInit);
  });

  /**
   * REST STT fallback endpoint (Saaras v4 codemix + keyterms).
   */
  app.post('/api/transcribe', async (c) => {
    const apiKey = c.env?.SARVAM_API_KEY?.trim();
    if (!apiKey) {
      return c.json(
        { error: 'SARVAM_API_KEY secret is not configured', code: 'MISSING_SECRETS' },
        503,
      );
    }

    let formData: FormData;
    try {
      formData = await c.req.formData();
    } catch {
      return c.json({ error: 'Expected multipart/form-data payload', code: 'INVALID_REQUEST' }, 400);
    }

    const file = formData.get('file');
    if (!file || typeof file === 'string') {
      return c.json({ error: 'Audio file field "file" is required', code: 'MISSING_AUDIO' }, 400);
    }

    const rawLang = formData.get('language_code');
    const langParsed = SupportedLanguageSchema.safeParse(rawLang);
    const languageCode = langParsed.success ? langParsed.data : 'unknown';

    let keyterms: string[] = [];
    const rawKeyterms = formData.get('keyterms');
    if (typeof rawKeyterms === 'string' && rawKeyterms.trim()) {
      try {
        keyterms = sanitizeKeyterms(JSON.parse(rawKeyterms));
      } catch {
        return c.json({ error: 'Invalid keyterms JSON array', code: 'INVALID_KEYTERMS' }, 400);
      }
    }

    const outbound = new FormData();
    outbound.append('file', file, (file as File).name || 'speech.webm');
    outbound.append('model', 'saaras:v4');
    outbound.append('mode', 'codemix');
    outbound.append('language_code', languageCode);
    if (keyterms.length > 0) {
      outbound.append('keyterms', JSON.stringify(keyterms));
    }

    try {
      const upstream = await fetch('https://api.sarvam.ai/speech-to-text', {
        method: 'POST',
        headers: {
          'api-subscription-key': apiKey,
        },
        body: outbound,
      });

      if (upstream.status === 429) {
        return c.json(
          { error: 'Sarvam speech recognition quota exhausted', code: 'QUOTA_EXHAUSTED' },
          429,
        );
      }

      if (!upstream.ok) {
        const detail = await upstream.text().catch(() => '');
        return c.json(
          {
            error: 'Sarvam speech recognition failed',
            code: 'PROVIDER_ERROR',
            status: upstream.status,
            detail: detail.slice(0, 300),
          },
          502,
        );
      }

      const payload = (await upstream.json()) as {
        transcript?: string;
        language_code?: string | null;
      };
      const transcript = (payload.transcript ?? '').trim();
      return c.json({
        transcript,
        language_code: payload.language_code ?? (langParsed.success ? langParsed.data : null),
        mode: 'live',
        unclear: transcript.length < 2,
      });
    } catch {
      return c.json({ error: 'Network error reaching Sarvam STT', code: 'UPSTREAM_UNREACHABLE' }, 502);
    }
  });

  app.post('/api/analyze', handleGeminiAnalyze);
  app.post('/api/extract', handleGeminiAnalyze);

  /**
   * Deterministic verification endpoint (no LLM involvement).
   */
  app.post('/api/verify', async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON request body', code: 'INVALID_REQUEST' }, 400);
    }

    const parsed = VerifyRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json(
        {
          error: 'Invalid verification payload',
          code: 'INVALID_REQUEST',
          details: parsed.error.flatten(),
        },
        400,
      );
    }

    const result = verifyDocument(parsed.data.extracted, parsed.data.savedPrescriptions, {
      ocrResults: parsed.data.ocrResults,
      requestedSlot: parsed.data.requestedSlot,
    });
    return c.json(result);
  });

  app.post('/api/tts', async (c) => {
    const apiKey = c.env?.SARVAM_API_KEY?.trim();
    if (!apiKey) {
      return c.json(
        { error: 'SARVAM_API_KEY secret is not configured', code: 'MISSING_SECRETS' },
        503,
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON request body', code: 'INVALID_REQUEST' }, 400);
    }

    const reqParsed = TtsRequestSchema.safeParse(rawBody);
    if (!reqParsed.success) {
      return c.json(
        { error: 'Invalid TTS payload', code: 'INVALID_REQUEST', details: reqParsed.error.flatten() },
        400,
      );
    }

    const { text, language_code, pace, speaker: requestedSpeaker } = reqParsed.data;
    if (requestedSpeaker && !ALL_ALLOWED_V4_SPEAKERS.has(requestedSpeaker)) {
      return c.json(
        { error: `Unsupported or legacy speaker ID: ${requestedSpeaker}`, code: 'INVALID_SPEAKER' },
        400,
      );
    }
    const speaker = requestedSpeaker ?? BULBUL_V4_SPEAKER_BY_LANGUAGE[language_code];

    try {
      const upstream = await fetch('https://api.sarvam.ai/text-to-speech', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': apiKey,
        },
        body: JSON.stringify({
          text,
          language_code,
          model: 'bulbul:v4-flash',
          speaker,
          pace,
          output_audio_codec: 'mp3',
          enable_preprocessing: true,
        }),
      });

      if (upstream.status === 429) {
        return c.json(
          { error: 'Sarvam TTS quota exhausted', code: 'QUOTA_EXHAUSTED' },
          429,
        );
      }

      if (!upstream.ok) {
        const detail = await upstream.text().catch(() => '');
        return c.json(
          {
            error: 'Sarvam TTS generation failed',
            code: 'PROVIDER_ERROR',
            status: upstream.status,
            detail: detail.slice(0, 300),
          },
          502,
        );
      }

      const payload = (await upstream.json()) as { audios?: string[] };
      const audioBase64 = payload.audios?.[0];
      if (!audioBase64 || typeof audioBase64 !== 'string') {
        return c.json(
          { error: 'Sarvam TTS returned empty audio payload', code: 'EMPTY_AUDIO' },
          502,
        );
      }

      return c.json({
        audioBase64,
        mimeType: 'audio/mpeg',
        speaker,
        pace,
      });
    } catch {
      return c.json({ error: 'Network error reaching Sarvam TTS', code: 'UPSTREAM_UNREACHABLE' }, 502);
    }
  });

  return app;
}

const app = createWorkerApp();
export default app;
