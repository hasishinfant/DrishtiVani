import { ExtractionResultSchema, OcrResultSchema } from '../../shared/schemas.ts';
import type {
  ExtractionResult,
  HealthResponse,
  OcrResult,
  SavedPrescription,
  SupportedLanguage,
  TimeSlot,
  TranscribeResponse,
  TtsResponse,
  VerificationResult,
  VoiceOption,
} from '../../shared/types.ts';
import { verifyDocument } from '../../shared/verifyEngine.ts';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
const OCR_BASE = (import.meta.env.VITE_OCR_BASE_URL ?? '').replace(/\/$/, '');

export const DEFAULT_VOICES_BY_LANGUAGE: Record<SupportedLanguage, VoiceOption[]> = {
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

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function isQuotaOrUnavailableError(err: unknown): boolean {
  if (err instanceof ApiError) {
    return (
      err.status === 429 ||
      err.status === 503 ||
      err.code === 'QUOTA_EXHAUSTED' ||
      err.code === 'MISSING_SECRETS' ||
      err.code === 'OFFLINE'
    );
  }
  return false;
}

export async function fetchHealth(): Promise<HealthResponse> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, mode: 'demo_only', hasGemini: false, hasSarvam: false };
  }
  try {
    const res = await fetch(`${API_BASE}/api/health`);
    if (!res.ok) {
      return { ok: false, mode: 'demo_only', hasGemini: false, hasSarvam: false };
    }
    return (await res.json()) as HealthResponse;
  } catch {
    return { ok: false, mode: 'demo_only', hasGemini: false, hasSarvam: false };
  }
}

export async function transcribeAudio(params: {
  audioBlob: Blob;
  extension: 'webm' | 'mp4';
  language: SupportedLanguage;
  keyterms: string[];
}): Promise<TranscribeResponse> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiError('Device is offline', 0, 'OFFLINE');
  }

  const form = new FormData();
  form.append('file', params.audioBlob, `question.${params.extension}`);
  form.append('language_code', params.language);
  if (params.keyterms.length > 0) {
    form.append('keyterms', JSON.stringify(params.keyterms.slice(0, 50)));
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/transcribe`, {
      method: 'POST',
      body: form,
    });
  } catch {
    throw new ApiError('Network unreachable', 0, 'OFFLINE');
  }

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
    throw new ApiError(
      errBody.error ?? 'Transcription failed',
      res.status,
      errBody.code ?? 'PROVIDER_ERROR',
    );
  }

  return (await res.json()) as TranscribeResponse;
}

export async function runOcrOnFrame(params: {
  frameDataUrl: string;
  language: SupportedLanguage;
}): Promise<OcrResult | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }
  try {
    const res = await fetch(`${OCR_BASE}/ocr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image_base64: params.frameDataUrl,
        language: params.language,
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const parsed = OcrResultSchema.safeParse(json);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function analyzeDocument(params: {
  frames: string[];
  question: string;
  language: SupportedLanguage;
  ocr_results?: OcrResult[];
}): Promise<ExtractionResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiError('Device is offline', 0, 'OFFLINE');
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
  } catch {
    throw new ApiError('Network unreachable', 0, 'OFFLINE');
  }

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
    throw new ApiError(
      errBody.error ?? 'Document extraction failed',
      res.status,
      errBody.code ?? 'PROVIDER_ERROR',
    );
  }

  const json = await res.json();
  const validated = ExtractionResultSchema.safeParse(json);
  if (!validated.success) {
    throw new ApiError('Invalid extraction response structure', 422, 'SCHEMA_VALIDATION_FAILED');
  }
  return validated.data;
}

export const extractDocument = analyzeDocument;

export async function verifyExtraction(params: {
  extracted: ExtractionResult;
  savedPrescriptions: SavedPrescription[];
  ocrResults?: OcrResult[];
  requestedSlot?: TimeSlot;
}): Promise<VerificationResult> {
  const localOptions = { ocrResults: params.ocrResults, requestedSlot: params.requestedSlot };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return verifyDocument(params.extracted, params.savedPrescriptions, localOptions);
  }

  try {
    const res = await fetch(`${API_BASE}/api/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (res.ok) {
      return (await res.json()) as VerificationResult;
    }
  } catch {
    // Fall back to identical local deterministic TypeScript engine if worker /api/verify unreachable
  }
  return verifyDocument(params.extracted, params.savedPrescriptions, localOptions);
}

export async function synthesizeSpeech(params: {
  text: string;
  language: SupportedLanguage;
  pace: number;
  speaker?: string;
}): Promise<TtsResponse> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiError('Device is offline', 0, 'OFFLINE');
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: params.text.slice(0, 2500),
        language_code: params.language,
        pace: params.pace,
        ...(params.speaker ? { speaker: params.speaker } : {}),
      }),
    });
  } catch {
    throw new ApiError('Network unreachable', 0, 'OFFLINE');
  }

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
    throw new ApiError(
      errBody.error ?? 'TTS failed',
      res.status,
      errBody.code ?? 'PROVIDER_ERROR',
    );
  }

  return (await res.json()) as TtsResponse;
}
