// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExtractionResultSchema } from '../../shared/schemas.ts';
import {
  buildSarvamRealtimeSttUrl,
  BULBUL_V4_SPEAKER_BY_LANGUAGE,
  createWorkerApp,
  sanitizeKeyterms,
} from '../../worker/src/index.ts';

describe('Cloudflare Worker Hono API, WebSocket Proxy & Safety Validation', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('enforces max 50 terms and 64 chars per term in sanitizeKeyterms', () => {
    const longName = 'A'.repeat(100);
    const input = [
      longName,
      'Glycomet-SR 500',
      'glycomet-sr 500',
      ...Array.from({ length: 60 }, (_, i) => `Med${i}`),
    ];
    const result = sanitizeKeyterms(input);
    expect(result.length).toBe(50);
    expect(result[0].length).toBe(64);
    expect(result[1]).toBe('Glycomet-SR 500');
  });

  it('uses exact required Bulbul v4 Flash language-specific speaker IDs and never legacy v3 names', () => {
    expect(BULBUL_V4_SPEAKER_BY_LANGUAGE['kn-IN']).toBe('chaitra_kn_conversation');
    expect(BULBUL_V4_SPEAKER_BY_LANGUAGE['ta-IN']).toBe('gokul_ta_narration');
    expect(BULBUL_V4_SPEAKER_BY_LANGUAGE['hi-IN']).toBe('ritu_hi_medical');
    expect(BULBUL_V4_SPEAKER_BY_LANGUAGE['en-IN']).toBe('ritu_en_medical');

    const legacyV3 = new Set(['shubh', 'priya', 'kavya', 'simran', 'ritu']);
    for (const speaker of Object.values(BULBUL_V4_SPEAKER_BY_LANGUAGE)) {
      expect(legacyV3.has(speaker)).toBe(false);
    }
  });

  it('builds Sarvam Realtime STT WebSocket URL with saaras:v4, codemix, fast, vad, 16kHz linear16, and keyterms', () => {
    const urlStr = buildSarvamRealtimeSttUrl({
      languageCode: 'auto',
      keyterms: ['Glycomet-SR 500', 'Telma 40'],
    });
    const url = new URL(urlStr);
    expect(url.origin + url.pathname).toBe('https://api.sarvam.ai/speech-to-text-realtime/ws');
    expect(url.searchParams.get('model')).toBe('saaras:v4');
    expect(url.searchParams.get('mode')).toBe('codemix');
    expect(url.searchParams.get('stream_type')).toBe('fast');
    expect(url.searchParams.get('endpointing')).toBe('vad');
    expect(url.searchParams.get('encoding')).toBe('linear16');
    expect(url.searchParams.get('sample_rate')).toBe('16000');
    expect(url.searchParams.get('language_code')).toBe('auto');
    expect(url.searchParams.get('keyterms')).toBe('["Glycomet-SR 500","Telma 40"]');
  });

  it('rejects non-WebSocket /api/sarvam/stt with 426 and missing secrets with 503', async () => {
    const app = createWorkerApp();
    const nonWs = await app.request('/api/sarvam/stt', {}, { SARVAM_API_KEY: 'k' });
    expect(nonWs.status).toBe(426);

    const missingSecret = await app.request(
      '/api/sarvam/stt',
      { headers: { Upgrade: 'websocket' } },
      {},
    );
    expect(missingSecret.status).toBe(503);
  });

  it('rejects malformed, unsupported, or incomplete Gemini extraction objects with Zod', () => {
    const invalid = ExtractionResultSchema.safeParse({
      document_type: 'medicine_strip',
      plain_explanation_native_script: '',
    });
    expect(invalid.success).toBe(false);

    const unsupportedUnit = ExtractionResultSchema.safeParse({
      document_type: 'medicine_strip',
      medicine_name: 'Metformin',
      brand_name: 'Glycomet-SR 500',
      active_ingredients: ['Metformin'],
      strength_value: '500',
      strength_unit: 'unsupported_unit',
      dosage_form: 'Tablet',
      formulation: 'Sustained Release',
      expiry_month_year: '08/2027',
      prescription_instructions: null,
      written_timing: null,
      lab_values: [],
      field_readability: {
        brand_name: 'clear',
        active_ingredients: 'clear',
        strength_value: 'clear',
        expiry_month_year: 'clear',
      },
      missing_fields: [],
      plain_explanation_native_script: 'Valid explanation',
    });
    expect(unsupportedUnit.success).toBe(false);

    const missingCriticalReadability = ExtractionResultSchema.safeParse({
      document_type: 'medicine_strip',
      medicine_name: 'Metformin',
      brand_name: 'Glycomet-SR 500',
      active_ingredients: ['Metformin'],
      strength_value: '500',
      strength_unit: 'mg',
      dosage_form: 'Tablet',
      formulation: 'Sustained Release',
      expiry_month_year: '08/2027',
      prescription_instructions: null,
      written_timing: null,
      lab_values: [],
      field_readability: {
        brand_name: 'clear',
      },
      missing_fields: [],
      plain_explanation_native_script: 'Valid explanation',
    });
    expect(missingCriticalReadability.success).toBe(false);
  });

  it('calls gemini-3.8-flash on /api/analyze with temperature 0 and responseJsonSchema, rejecting malformed JSON safely', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{not-valid-json' }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    globalThis.fetch = fetchMock;

    const app = createWorkerApp();
    const res = await app.request(
      '/api/analyze',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          frames: ['data:image/jpeg;base64,' + 'A'.repeat(40)],
          question: 'What medicine is this?',
          language: 'kn-IN',
        }),
      },
      { GEMINI_API_KEY: 'test-gemini-key' },
    );

    expect(res.status).toBe(422);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('gemini-3.8-flash:generateContent');
    const parsedReq = JSON.parse(init.body as string);
    expect(parsedReq.generationConfig.temperature).toBe(0);
    expect(parsedReq.generationConfig.responseMimeType).toBe('application/json');
    expect(parsedReq.generationConfig.responseJsonSchema).toBeDefined();
  });

  it('runs deterministic verification on /api/verify', async () => {
    const app = createWorkerApp();
    const res = await app.request(
      '/api/verify',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          extracted: {
            document_type: 'medicine_strip',
            medicine_name: 'Metformin Hydrochloride 500 mg',
            brand_name: 'Obimet SR 500',
            active_ingredients: ['Metformin Hydrochloride'],
            strength_value: '500',
            strength_unit: 'mg',
            dosage_form: 'Tablet',
            formulation: 'Sustained Release',
            expiry_month_year: '11/2027',
            prescription_instructions: null,
            written_timing: null,
            lab_values: [],
            field_readability: {
              brand_name: 'clear',
              medicine_name: 'clear',
              active_ingredients: 'clear',
              strength_value: 'clear',
              strength_unit: 'clear',
              expiry_month_year: 'clear',
            },
            missing_fields: [],
            plain_explanation_native_script: 'Obimet SR 500',
          },
          savedPrescriptions: [
            {
              brandName: 'Glycomet-SR 500',
              medicineName: 'Metformin Hydrochloride 500 mg',
              activeIngredients: ['Metformin Hydrochloride'],
              strengthValue: '500',
              strengthUnit: 'mg',
              dosageForm: 'Tablet',
              formulation: 'Sustained Release',
              writtenTiming: 'after dinner',
              scheduleSlot: 'night',
              confirmedByCaregiver: true,
              confirmedAt: '2026-11-01T00:00:00Z',
            },
          ],
        }),
      },
      {},
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as { verdict: string; reasonCode: string };
    expect(body.verdict).toBe('amber');
    expect(body.reasonCode).toBe('BRAND_DIFFERENCE');
  });

  it('calls bulbul:v4-flash with pace 0.85, mp3 codec, language-specific v4 speakers, and rejects legacy v3 speaker names', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ request_id: 'r1', audios: ['SUQzmockbase64'] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock;

    const app = createWorkerApp();

    // Reject legacy v3 speaker
    const legacyRes = await app.request(
      '/api/tts',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: 'Hello',
          language_code: 'hi-IN',
          pace: 0.85,
          speaker: 'shubh',
        }),
      },
      { SARVAM_API_KEY: 'test-sarvam-key' },
    );
    expect(legacyRes.status).toBe(400);

    // Valid Kannada default v4 speaker
    const res = await app.request(
      '/api/tts',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: 'ನಮಸ್ಕಾರ',
          language_code: 'kn-IN',
          pace: 0.85,
        }),
      },
      { SARVAM_API_KEY: 'test-sarvam-key' },
    );

    expect(res.status).toBe(200);
    const data = (await res.json()) as { audioBase64: string; speaker: string };
    expect(data.audioBase64).toBe('SUQzmockbase64');
    expect(data.speaker).toBe('chaitra_kn_conversation');

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const sent = JSON.parse(init.body as string);
    expect(sent.model).toBe('bulbul:v4-flash');
    expect(sent.pace).toBe(0.85);
    expect(sent.output_audio_codec).toBe('mp3');
    expect(sent.language_code).toBe('kn-IN');
    expect(sent.speaker).toBe('chaitra_kn_conversation');
  });
});
