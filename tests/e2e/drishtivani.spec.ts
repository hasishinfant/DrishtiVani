import { expect, test } from '@playwright/test';

// Valid tiny silent base64 MP3 stub for mocking /api/tts in E2E
const TINY_MP3_BASE64 =
  '//uQxAAAAAAAAAAAAAAAAAAAAAAAWGluZwAAAA8AAAACAAADhACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA//uQxA';

test.describe('DrishtiVani Real-Time Voice & Camera E2E Flows', () => {
  test('real-time AudioWorklet + WebSocket STT, rolling 5-frame buffer -> /api/analyze -> /api/verify -> /api/tts, and camera switch', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      permissions: ['camera', 'microphone'],
    });
    const page = await context.newPage();

    let receivedPcm16Chunks = 0;
    let firstPcmByteLen = 0;
    let analyzeFramesCount = 0;
    let ttsSpeakerUsed = '';
    let slowerTtsRequested = false;

    await page.route('**/api/health', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, mode: 'live', hasGemini: true, hasSarvam: true }),
      });
    });

    await page.routeWebSocket('**/api/sarvam/stt*', (ws) => {
      ws.send(JSON.stringify({ event: 'session.begin', request_id: 'req-e2e-1' }));

      ws.onMessage((message) => {
        try {
          const msg = JSON.parse(String(message)) as { event?: string; audio?: string };
          if (msg.event === 'audio_input' && msg.audio) {
            receivedPcm16Chunks += 1;
            if (firstPcmByteLen === 0) {
              firstPcmByteLen = Uint8Array.from(atob(msg.audio), (c) => c.charCodeAt(0)).byteLength;
            }
            if (receivedPcm16Chunks === 2) {
              ws.send(JSON.stringify({ event: 'vad.speech_start', utterance_idx: 0 }));
              ws.send(
                JSON.stringify({
                  event: 'transcript.partial',
                  utterance_idx: 0,
                  text: 'Is this my Glycomet...',
                }),
              );
            }
            if (receivedPcm16Chunks === 5) {
              ws.send(JSON.stringify({ event: 'vad.speech_end', utterance_idx: 0 }));
              ws.send(
                JSON.stringify({
                  event: 'transcript.final',
                  utterance_idx: 0,
                  text: 'Is this my Glycomet-SR 500 tablet?',
                }),
              );
            }
          }
        } catch {
          // ignore
        }
      });
    });

    await page.route('**/api/analyze', async (route) => {
      const body = route.request().postDataJSON() as { frames?: string[] };
      analyzeFramesCount = body.frames?.length ?? 0;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          document_type: 'medicine_strip',
          medicine_name: 'Metformin Hydrochloride 500 mg',
          brand_name: 'Glycomet-SR 500',
          active_ingredients: ['Metformin Hydrochloride'],
          strength_value: '500',
          strength_unit: 'mg',
          dosage_form: 'Tablet',
          formulation: 'Sustained Release',
          expiry_month_year: '08/2027',
          prescription_instructions: '1 tablet after dinner',
          written_timing: 'after dinner',
          lab_values: [],
          field_readability: {
            brand_name: 'clear',
            medicine_name: 'clear',
            active_ingredients: 'clear',
            strength_value: 'clear',
            strength_unit: 'clear',
            dosage_form: 'clear',
            formulation: 'clear',
            expiry_month_year: 'clear',
          },
          missing_fields: [],
          plain_explanation_native_script:
            'This is Glycomet-SR 500, Metformin 500 mg, valid until August 2027.',
        }),
      });
    });

    await page.route('**/api/tts', async (route) => {
      const body = route.request().postDataJSON() as { pace?: number; speaker?: string };
      ttsSpeakerUsed = body.speaker ?? '';
      if (body.pace && body.pace <= 0.75) {
        slowerTtsRequested = true;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          audioBase64: TINY_MP3_BASE64,
          mimeType: 'audio/mpeg',
          speaker: ttsSpeakerUsed || 'ritu_en_medical',
          pace: body.pace ?? 0.85,
        }),
      });
    });

    await page.goto('/');

    await expect(page.getByTestId('camera-status-badge')).toHaveAttribute('title', 'Camera Active');
    await expect(page.getByTestId('turn-state-badge')).toHaveCount(0);

    // Open Caregiver modal to enable Judge Debug Overlay and toggle Rear <-> Front camera
    await page.getByTestId('caregiver-drawer-toggle').click();
    await page.getByTestId('debug-overlay-toggle').check();
    await page.getByTestId('switch-camera-btn').click();
    await expect(page.getByTestId('switch-camera-btn')).toContainText('Front');
    await page.getByTestId('switch-camera-btn').click();
    await expect(page.getByTestId('switch-camera-btn')).toContainText('Rear');
    await page.getByTestId('caregiver-drawer-close').click();
    await expect(page.getByTestId('turn-state-badge')).toContainText('IDLE');

    // Tap & Speak opens AudioWorklet -> WebSocket -> partial -> final -> analyze -> verify -> tts
    await page.getByTestId('tap-and-speak-btn').click();

    await expect(page.getByTestId('verdict-card')).toHaveAttribute('data-verdict', 'green');
    await expect(page.getByTestId('verdict-explanation')).toContainText('Glycomet-SR 500');
    expect(receivedPcm16Chunks).toBeGreaterThanOrEqual(5);
    expect(firstPcmByteLen).toBe(3200); // 100 ms @ 16 kHz mono PCM16
    expect(analyzeFramesCount).toBeGreaterThanOrEqual(1);
    expect(analyzeFramesCount).toBeLessThanOrEqual(3);
    expect(ttsSpeakerUsed).toBe('ritu_en_medical');

    // Repeat Slower uses 0.7x pace
    await page.getByTestId('repeat-slower-btn').click();
    await expect.poll(() => slowerTtsRequested).toBe(true);

    // Voice preview & switching in Caregiver & Demo drawer
    await page.getByTestId('caregiver-drawer-toggle').click();
    await page.getByTestId('sample-voice-aparna_en_companion').click();
    await expect.poll(() => ttsSpeakerUsed).toBe('aparna_en_companion');
    await page.getByTestId('select-voice-aparna_en_companion').click();

    await context.close();
  });

  test('interrupts SPEAKING playback cleanly on VAD speech_start (barge-in turn-taking)', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      permissions: ['camera', 'microphone'],
    });
    const page = await context.newPage();

    let serverWs: import('@playwright/test').WebSocketRoute | null = null;
    let analyzeCount = 0;

    await page.route('**/api/health', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, mode: 'live', hasGemini: true, hasSarvam: true }),
      });
    });

    await page.routeWebSocket('**/api/sarvam/stt*', (ws) => {
      serverWs = ws;
      ws.send(JSON.stringify({ event: 'session.begin', request_id: 'req-barge-in' }));
      let chunks = 0;
      ws.onMessage((message) => {
        try {
          const msg = JSON.parse(String(message)) as { event?: string };
          if (msg.event === 'audio_input') {
            chunks += 1;
            if (chunks === 3) {
              ws.send(
                JSON.stringify({
                  event: 'transcript.final',
                  utterance_idx: 0,
                  text: 'Check this tablet strip',
                }),
              );
            }
          }
        } catch {
          // ignore
        }
      });
    });

    await page.route('**/api/analyze', async (route) => {
      analyzeCount += 1;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          document_type: 'medicine_strip',
          medicine_name: 'Metformin Hydrochloride 500 mg',
          brand_name: 'Glycomet-SR 500',
          active_ingredients: ['Metformin Hydrochloride'],
          strength_value: '500',
          strength_unit: 'mg',
          dosage_form: 'Tablet',
          formulation: 'Sustained Release',
          expiry_month_year: '08/2027',
          prescription_instructions: '1 tablet after dinner',
          written_timing: 'after dinner',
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
          plain_explanation_native_script: 'Glycomet-SR 500 matches your saved record.',
        }),
      });
    });

    // Keep /api/tts in flight for 1.5s so SPEAKING state is cleanly observable for barge-in
    await page.route('**/api/tts', async (route) => {
      await new Promise((r) => setTimeout(r, 1500));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          audioBase64: TINY_MP3_BASE64,
          mimeType: 'audio/mpeg',
          speaker: 'ritu_en_medical',
          pace: 0.85,
        }),
      });
    });

    await page.goto('/');
    await page.getByTestId('caregiver-drawer-toggle').click();
    await page.getByTestId('debug-overlay-toggle').check();
    await page.getByTestId('caregiver-drawer-close').click();
    await page.getByTestId('tap-and-speak-btn').click();
    await expect.poll(() => analyzeCount).toBe(1);
    await expect(page.getByTestId('turn-state-badge')).toContainText('SPEAKING');

    // Simulate Sarvam VAD detecting user speaking while playback is active -> barge-in to LISTENING
    serverWs!.send(JSON.stringify({ event: 'vad.speech_start', utterance_idx: 1 }));
    await expect(page.getByTestId('turn-state-badge')).toContainText('LISTENING');

    // Follow-up utterance about tonight's schedule opens schedule modal
    serverWs!.send(
      JSON.stringify({
        event: 'transcript.final',
        utterance_idx: 1,
        text: 'What tablets do I take tonight?',
      }),
    );
    await expect(page.getByTestId('tonights-schedule-modal')).toBeVisible();

    await context.close();
  });

  test('handles denied camera & microphone permissions gracefully and still supports Demo Mode', async ({
    browser,
  }) => {
    const context = await browser.newContext({ permissions: [] });
    const page = await context.newPage();

    await page.addInitScript(() => {
      if (navigator.mediaDevices) {
        navigator.mediaDevices.getUserMedia = async () => {
          const err = new Error('Permission denied');
          err.name = 'NotAllowedError';
          throw err;
        };
      }
    });

    await page.route('**/api/health', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, mode: 'live', hasGemini: true, hasSarvam: true }),
      });
    });

    await page.goto('/');

    await expect(page.getByTestId('camera-status-badge')).toHaveAttribute(
      'title',
      'Camera Permission Needed',
    );

    await page.getByTestId('tap-and-speak-btn').click();
    await expect(page.getByTestId('status-banner')).toContainText(/Microphone permission denied/i);
    await expect(page.getByTestId('caregiver-drawer-body')).toBeVisible();

    // Demo Mode remains usable without camera/mic
    await page.getByTestId('demo-scenario-brand-swap-amber').click();
    await expect(page.getByTestId('verdict-card')).toHaveAttribute('data-verdict', 'amber');
    await expect(page.getByTestId('demo-mode-badge')).toBeVisible();

    await context.close();
  });

  test('handles offline fallback cleanly using saved schedule & Demo Mode without crashing', async ({
    browser,
  }) => {
    const context = await browser.newContext({ permissions: ['camera', 'microphone'] });
    const page = await context.newPage();

    await page.goto('/');
    await expect(page.getByTestId('camera-status-badge')).toHaveAttribute('title', 'Camera Active');

    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));

    await expect(page.getByTestId('offline-banner')).toBeVisible();

    await page.getByTestId('tonights-schedule-btn').click();
    await expect(page.getByTestId('tonights-schedule-modal')).toContainText('Glycomet-SR 500');

    await page.getByRole('button', { name: 'Close schedule' }).click();
    await page.getByTestId('caregiver-drawer-toggle').click();
    await page.getByTestId('demo-scenario-cut-strip-red').click();
    await expect(page.getByTestId('verdict-card')).toHaveAttribute('data-verdict', 'red');

    await context.close();
  });

  test('handles exhausted quota (HTTP 429) safely without silently faking live verification', async ({
    browser,
  }) => {
    const context = await browser.newContext({ permissions: ['camera', 'microphone'] });
    const page = await context.newPage();

    await page.route('**/api/health', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, mode: 'live', hasGemini: true, hasSarvam: true }),
      });
    });

    await page.routeWebSocket('**/api/sarvam/stt*', (ws) => {
      ws.send(JSON.stringify({ event: 'session.begin', request_id: 'req-429' }));
      let chunks = 0;
      ws.onMessage((message) => {
        const msg = JSON.parse(String(message)) as { event?: string };
        if (msg.event === 'audio_input') {
          chunks += 1;
          if (chunks === 3) {
            ws.send(
              JSON.stringify({
                event: 'transcript.final',
                utterance_idx: 0,
                text: 'Check this tablet strip',
              }),
            );
          }
        }
      });
    });

    await page.route('**/api/analyze', async (route) => {
      await route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Gemini API quota exhausted', code: 'QUOTA_EXHAUSTED' }),
      });
    });

    await page.route('**/api/tts', async (route) => {
      await route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Sarvam TTS quota exhausted', code: 'QUOTA_EXHAUSTED' }),
      });
    });

    await page.goto('/');
    await page.getByTestId('tap-and-speak-btn').click();

    await expect(page.getByTestId('verdict-card')).toHaveCount(0);
    await expect(page.getByTestId('status-banner')).toBeVisible();
    await expect(page.getByTestId('caregiver-drawer-body')).toBeVisible();

    await page.getByTestId('demo-scenario-prescription-reminder').click();
    await expect(page.getByTestId('demo-mode-badge')).toBeVisible();
    await expect(page.getByTestId('reminder-confirmation-box')).toBeVisible();

    await context.close();
  });

  test('coaches and retries with a closer view when label text is not legible', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      permissions: ['camera', 'microphone'],
    });
    const page = await context.newPage();

    let extractAttempt = 0;

    await page.route('**/api/health', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, mode: 'live', hasGemini: true, hasSarvam: true }),
      });
    });

    await page.routeWebSocket('**/api/sarvam/stt*', (ws) => {
      ws.send(JSON.stringify({ event: 'session.begin', request_id: 'req-retry' }));
      let chunks = 0;
      ws.onMessage((message) => {
        const msg = JSON.parse(String(message)) as { event?: string };
        if (msg.event === 'audio_input') {
          chunks += 1;
          if (chunks === 3) {
            ws.send(
              JSON.stringify({
                event: 'transcript.final',
                utterance_idx: 0,
                text: 'Is this my tablet?',
              }),
            );
          }
        }
      });
    });

    await page.route('**/api/analyze', async (route) => {
      extractAttempt += 1;
      if (extractAttempt === 1) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            document_type: 'medicine_strip',
            medicine_name: null,
            brand_name: 'Glycomet-SR',
            active_ingredients: [],
            strength_value: null,
            strength_unit: null,
            dosage_form: 'Tablet',
            formulation: 'Sustained Release',
            expiry_month_year: '08/2027',
            prescription_instructions: null,
            written_timing: null,
            lab_values: [],
            field_readability: {
              brand_name: 'unclear',
              active_ingredients: 'unclear',
              strength_value: 'unclear',
              expiry_month_year: 'clear',
            },
            missing_fields: ['active_ingredients', 'strength_value'],
            plain_explanation_native_script:
              'The tablet strength and ingredients are blurry. Please hold closer.',
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          document_type: 'medicine_strip',
          medicine_name: 'Metformin Hydrochloride 500 mg',
          brand_name: 'Glycomet-SR 500',
          active_ingredients: ['Metformin Hydrochloride'],
          strength_value: '500',
          strength_unit: 'mg',
          dosage_form: 'Tablet',
          formulation: 'Sustained Release',
          expiry_month_year: '08/2027',
          prescription_instructions: '1 tablet after dinner',
          written_timing: 'after dinner',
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
          plain_explanation_native_script:
            'This is Glycomet-SR 500, Metformin 500 mg, valid until August 2027.',
        }),
      });
    });

    await page.route('**/api/tts', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          audioBase64: TINY_MP3_BASE64,
          mimeType: 'audio/mpeg',
          speaker: 'ritu_en_medical',
          pace: 0.85,
        }),
      });
    });

    await page.goto('/');
    await page.getByTestId('tap-and-speak-btn').click();

    await expect(page.getByTestId('verdict-card')).toHaveAttribute('data-verdict', 'red');
    await expect(page.getByTestId('retry-closer-btn')).toBeVisible();

    await page.getByTestId('retry-closer-btn').click();
    await expect(page.getByTestId('verdict-card')).toHaveAttribute('data-verdict', 'green');

    await context.close();
  });

  test('renders live PaddleOCR bounding-box overlay and fails safely when OCR and Gemini disagree', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      permissions: ['camera', 'microphone'],
    });
    const page = await context.newPage();

    let ocrResultsForwarded = 0;

    await page.route('**/api/health', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, mode: 'live', hasGemini: true, hasSarvam: true }),
      });
    });

    await page.route('**/ocr', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          text: 'Glycomet-SR 850 mg\nEXP 08/2027',
          lines: [
            {
              text: 'Glycomet-SR 850 mg',
              confidence: 0.96,
              bbox: [
                [24, 30],
                [280, 30],
                [280, 68],
                [24, 68],
              ],
              readable: true,
            },
            {
              text: 'EXP 08/2027',
              confidence: 0.93,
              bbox: [
                [24, 90],
                [180, 90],
                [180, 120],
                [24, 120],
              ],
              readable: true,
            },
          ],
          bounding_boxes: [
            [
              [24, 30],
              [280, 30],
              [280, 68],
              [24, 68],
            ],
          ],
          recognition_confidence: 0.945,
          selected_language: 'en-IN',
          detection_model: 'PP-OCRv5_mobile_det',
          recognition_model: 'en_PP-OCRv5_mobile_rec',
          unreadable_regions: [
            {
              text: '',
              confidence: 0.41,
              bbox: [
                [24, 150],
                [140, 150],
                [140, 175],
                [24, 175],
              ],
              reason: 'low_confidence',
            },
          ],
          image_width: 320,
          image_height: 240,
          latency_ms: 185,
        }),
      });
    });

    await page.routeWebSocket('**/api/sarvam/stt*', (ws) => {
      ws.send(JSON.stringify({ event: 'session.begin', request_id: 'req-ocr-1' }));
      let chunks = 0;
      ws.onMessage((message) => {
        const msg = JSON.parse(String(message)) as { event?: string };
        if (msg.event === 'audio_input') {
          chunks += 1;
          if (chunks === 4) {
            ws.send(
              JSON.stringify({
                event: 'transcript.final',
                utterance_idx: 0,
                text: 'Verify this medicine strip',
              }),
            );
          }
        }
      });
    });

    await page.route('**/api/analyze', async (route) => {
      const body = route.request().postDataJSON() as { ocr_results?: unknown[] };
      ocrResultsForwarded = body.ocr_results?.length ?? 0;
      // Gemini returns 500 mg while OCR read 850 mg -> must trigger Red OCR_GEMINI_DISAGREEMENT
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          document_type: 'medicine_strip',
          medicine_name: 'Metformin Hydrochloride 500 mg',
          brand_name: 'Glycomet-SR 500',
          active_ingredients: ['Metformin Hydrochloride'],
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
            medicine_name: 'clear',
            active_ingredients: 'clear',
            strength_value: 'clear',
            strength_unit: 'clear',
            expiry_month_year: 'clear',
          },
          missing_fields: [],
          plain_explanation_native_script:
            'Label shows Glycomet-SR 500 mg, valid until August 2027.',
        }),
      });
    });

    await page.route('**/api/tts', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          audioBase64: TINY_MP3_BASE64,
          mimeType: 'audio/mpeg',
          speaker: 'ritu_en_medical',
          pace: 0.85,
        }),
      });
    });

    await page.goto('/');
    await page.getByTestId('caregiver-drawer-toggle').click();
    await page.getByTestId('debug-overlay-toggle').check();
    await page.getByTestId('caregiver-drawer-close').click();
    await page.getByTestId('tap-and-speak-btn').click();

    await expect(page.getByTestId('ocr-camera-overlay')).toBeVisible();
    await expect(page.getByTestId('verdict-card')).toHaveAttribute('data-verdict', 'red');
    await expect(page.getByTestId('verdict-card')).toContainText(/disagreed/i);
    expect(ocrResultsForwarded).toBeGreaterThanOrEqual(1);

    await context.close();
  });

  test('does not cross-check OCR from a previous strip against a new strip (stale OCR regression)', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      permissions: ['camera', 'microphone'],
    });
    const page = await context.newPage();

    // Strip A (first turn) reads 850 mg; strip B (second turn) reads 500 mg.
    let ocrPhase: 'A' | 'B' = 'A';
    let analyzeCalls = 0;
    let secondTurnOcrTexts: string[] = [];

    const ocrBody = (line: string) => ({
      text: `${line}\nEXP 08/2027`,
      lines: [
        { text: line, confidence: 0.96, bbox: [[24, 30], [280, 30], [280, 68], [24, 68]], readable: true },
        { text: 'EXP 08/2027', confidence: 0.93, bbox: [[24, 90], [180, 90], [180, 120], [24, 120]], readable: true },
      ],
      bounding_boxes: [[[24, 30], [280, 30], [280, 68], [24, 68]]],
      recognition_confidence: 0.945,
      selected_language: 'en-IN',
      detection_model: 'PP-OCRv5_mobile_det',
      recognition_model: 'en_PP-OCRv5_mobile_rec',
      unreadable_regions: [],
      image_width: 320,
      image_height: 240,
      latency_ms: 50,
    });

    const extraction = (strength: string) => ({
      document_type: 'medicine_strip',
      medicine_name: `Metformin Hydrochloride ${strength} mg`,
      brand_name: `Glycomet-SR ${strength}`,
      active_ingredients: ['Metformin Hydrochloride'],
      strength_value: strength,
      strength_unit: 'mg',
      dosage_form: 'Tablet',
      formulation: 'Sustained Release',
      expiry_month_year: '08/2027',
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
      plain_explanation_native_script: `Label shows Glycomet-SR ${strength} mg.`,
    });

    await page.route('**/api/health', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, mode: 'live', hasGemini: true, hasSarvam: true }),
      });
    });

    await page.route('**/ocr', async (route) => {
      const line = ocrPhase === 'A' ? 'Glycomet-SR 850 mg' : 'Glycomet-SR 500 mg';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(ocrBody(line)),
      });
    });

    await page.routeWebSocket('**/api/sarvam/stt*', (ws) => {
      ws.send(JSON.stringify({ event: 'session.begin', request_id: 'req-stale-ocr' }));
      let chunks = 0;
      ws.onMessage((message) => {
        const msg = JSON.parse(String(message)) as { event?: string };
        if (msg.event === 'audio_input') {
          chunks += 1;
          // Wait ~1.2 s so rolling OCR has run on this strip before the question ends
          if (chunks === 12) {
            ws.send(
              JSON.stringify({
                event: 'transcript.final',
                utterance_idx: 0,
                text: 'Verify this medicine strip',
              }),
            );
          }
        }
      });
    });

    await page.route('**/api/analyze', async (route) => {
      analyzeCalls += 1;
      const body = route.request().postDataJSON() as {
        ocr_results?: Array<{ lines: Array<{ text: string }> }>;
      };
      if (analyzeCalls === 2) {
        secondTurnOcrTexts = (body.ocr_results ?? []).flatMap((r) => r.lines.map((l) => l.text));
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(extraction(analyzeCalls === 1 ? '850' : '500')),
      });
    });

    await page.route('**/api/tts', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          audioBase64: TINY_MP3_BASE64,
          mimeType: 'audio/mpeg',
          speaker: 'ritu_en_medical',
          pace: 0.85,
        }),
      });
    });

    await page.goto('/');

    // Turn 1: strip A
    await page.getByTestId('tap-and-speak-btn').click();
    await expect(page.getByTestId('verdict-card')).toBeVisible();
    // Let rolling OCR keep collecting strip-A results after the answer, as on a real device
    await page.waitForTimeout(1500);
    await page.getByRole('button', { name: 'Close result' }).click();

    // Turn 2: user now points the camera at strip B and asks again
    ocrPhase = 'B';
    await page.getByTestId('tap-and-speak-btn').click();
    await expect.poll(() => analyzeCalls).toBe(2);

    expect(secondTurnOcrTexts.length).toBeGreaterThanOrEqual(1);
    expect(secondTurnOcrTexts.some((t) => t.includes('850'))).toBe(false);
    await expect(page.getByTestId('verdict-card')).toHaveAttribute('data-verdict', 'green');

    await context.close();
  });

  test('sample strip speaks the elder question in a second voice, then the answer', async ({ browser }) => {
    const context = await browser.newContext({ permissions: ['camera', 'microphone'] });
    const page = await context.newPage();
    const ttsRequests: Array<{ text: string; speaker?: string; language_code: string }> = [];

    await page.route('**/api/health', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, mode: 'live', hasGemini: true, hasSarvam: true }),
      });
    });
    await page.route('**/api/tts', async (route) => {
      const body = route.request().postDataJSON() as { text: string; speaker?: string; language_code: string };
      ttsRequests.push(body);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          audioBase64: TINY_MP3_BASE64,
          mimeType: 'audio/mpeg',
          speaker: body.speaker ?? 'ritu_en_medical',
          pace: 0.85,
        }),
      });
    });

    await page.goto('/');
    await page.getByTestId('caregiver-drawer-toggle').click();
    await page.getByTestId('demo-scenario-wrong-time-red').click();

    await expect(page.getByTestId('asked-question')).toContainText('Is this my night tablet?');
    await expect.poll(() => ttsRequests.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);

    expect(ttsRequests[0].text).toBe('Is this my night tablet?');
    expect(ttsRequests[0].speaker).toBeTruthy();
    // A different person from the answer voice (ritu_*)
    expect(ttsRequests[0].speaker?.startsWith('ritu_')).toBe(false);
    expect(ttsRequests[1].text).toContain('Stop. Amlopress 5 is your morning medicine');

    await context.close();
  });

  test('answers in the language the user spoke, even when Sarvam labels romanised Hindi as English', async ({ browser }) => {
    const context = await browser.newContext({ permissions: ['camera', 'microphone'] });
    const page = await context.newPage();
    let analyzeLanguage = '';
    const ttsLanguages: string[] = [];

    await page.route('**/api/health', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, mode: 'live', hasGemini: true, hasSarvam: true }),
      });
    });
    await page.routeWebSocket('**/api/sarvam/stt*', (ws) => {
      ws.send(JSON.stringify({ event: 'session.begin', request_id: 'req-lang' }));
      let chunks = 0;
      ws.onMessage((message) => {
        const msg = JSON.parse(String(message)) as { event?: string };
        if (msg.event === 'audio_input' && ++chunks === 4) {
          // Exact live Sarvam output for a Hindi question in auto mode
          ws.send(JSON.stringify({ event: 'transcript.final', utterance_idx: 0, text: 'Kya yeh meri raat ki dawa hai?', language: 'en-IN' }));
        }
      });
    });
    await page.route('**/api/analyze', async (route) => {
      analyzeLanguage = (route.request().postDataJSON() as { language: string }).language;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          document_type: 'medicine_strip',
          medicine_name: 'Metformin Hydrochloride 500 mg',
          brand_name: 'Glycomet-SR 500',
          active_ingredients: ['Metformin Hydrochloride'],
          strength_value: '500',
          strength_unit: 'mg',
          dosage_form: 'Tablet',
          formulation: 'Sustained Release',
          expiry_month_year: '08/2027',
          prescription_instructions: null,
          written_timing: null,
          lab_values: [],
          field_readability: { brand_name: 'clear', medicine_name: 'clear', active_ingredients: 'clear', strength_value: 'clear', strength_unit: 'clear', expiry_month_year: 'clear' },
          missing_fields: [],
          plain_explanation_native_script: 'यह ग्लाइकोमेट-एसआर 500 है।',
        }),
      });
    });
    await page.route('**/api/tts', async (route) => {
      ttsLanguages.push((route.request().postDataJSON() as { language_code: string }).language_code);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ audioBase64: TINY_MP3_BASE64, mimeType: 'audio/mpeg', speaker: 'ritu_hi_medical', pace: 0.85 }),
      });
    });

    await page.goto('/');
    await page.getByTestId('tap-and-speak-btn').click();

    await expect(page.getByTestId('verdict-card')).toBeVisible();
    expect(analyzeLanguage).toBe('hi-IN');
    await expect.poll(() => ttsLanguages[0]).toBe('hi-IN');
    // The app itself switches to Hindi
    await expect(page.getByTestId('asked-question')).toContainText('आपने पूछा');

    await context.close();
  });
});
