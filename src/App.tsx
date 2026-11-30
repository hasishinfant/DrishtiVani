import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  CameraOff,
  Info,
  Mic,
  Moon,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Square,
  WifiOff,
} from 'lucide-react';
import type {
  ExtractionResult,
  MedicationReminder,
  OcrResult,
  SavedPrescription,
  SuggestedReminder,
  SupportedLanguage,
  TurnState,
  VerificationResult,
} from '../shared/types.ts';
import { CaregiverDrawer } from './components/CaregiverDrawer.tsx';
import { hasSeenIntro, JudgeIntro, markIntroSeen } from './components/JudgeIntro.tsx';
import { OcrOverlay } from './components/OcrOverlay.tsx';
import { TonightsScheduleModal } from './components/TonightsScheduleModal.tsx';
import { VerdictCard } from './components/VerdictCard.tsx';
import {
  buildConsentedKeyterms,
  db,
  DEFAULT_SPEAKER_BY_LANGUAGE,
  deleteAllLocalData,
  initializeAppStorage,
  seedSamplePrescriptions,
  setLanguagePreference,
  setVoiceForLanguage,
  updatePreferences,
} from './db/database.ts';
import type { DemoScenario } from './demo/scenarios.ts';
import { redReasonText } from './i18n/reasons.ts';
import { TRANSLATIONS } from './i18n/translations.ts';
import {
  analyzeDocument,
  ApiError,
  DEFAULT_VOICES_BY_LANGUAGE,
  fetchHealth,
  isQuotaOrUnavailableError,
  runOcrOnFrame,
  synthesizeSpeech,
  verifyExtraction,
} from './utils/apiClient.ts';
import {
  captureFrameFromVideo,
  selectSharpestFrames,
  type SampledFrame,
} from './utils/frameSampling.ts';
import {
  buildTonightsScheduleSpeech,
  buildWrongSlotSpeech,
  classifyVoiceIntent,
  detectSpokenLanguage,
  extractRequestedSlot,
} from './utils/intentGuard.ts';
import { buildFamilyAlertMessage, buildWhatsAppLink, shouldOfferFamilyAlert } from './utils/familyAlert.ts';
import { scheduleConfirmedReminder } from './utils/notifications.ts';
import { RealtimeSttSession } from './utils/realtimeStt.ts';
import {
  playBase64Mp3,
  speakWithBrowserSynthesisFallback,
  stopActiveAudioPlayback,
} from './utils/speechAndAudio.ts';

type CameraState = 'initializing' | 'active' | 'denied' | 'unavailable';

interface ActiveResult {
  extraction: ExtractionResult;
  verification: VerificationResult;
  isDemo: boolean;
  demoImageUrl?: string | null;
  /** The question that was asked (spoken by the user, or the sample strip's synthetic question). */
  askedQuestion?: string;
}

const SAMPLE_GREETING_BY_LANGUAGE: Record<SupportedLanguage, string> = {
  'kn-IN': 'ನಮಸ್ಕಾರ, ನಾನು ದೃಷ್ಟಿವಾಣಿ. ನಿಮ್ಮ ಔಷಧಿಗಳನ್ನು ಓದಲು ಸಿದ್ಧನಿದ್ದೇನೆ.',
  'ta-IN': 'வணக்கம், நான் திருஷ்டிவாணி. உங்கள் மருந்துகளைப் படிக்கத் தயாராக உள்ளேன்.',
  'hi-IN': 'नमस्ते, मैं दृष्टिवाणी हूँ। आपकी दवाइयाँ पढ़ने के लिए तैयार हूँ।',
  'en-IN': 'Namaste, I am DrishtiVani. I am ready to read your medicine labels clearly.',
};

export function App() {
  const prescriptions = useLiveQuery(() => db.prescriptions.toArray(), [], [] as SavedPrescription[]);
  const reminders = useLiveQuery(() => db.reminders.toArray(), [], [] as MedicationReminder[]);
  const prefs = useLiveQuery(() => db.preferences.get('primary'), [], undefined);

  const language: SupportedLanguage = prefs?.language ?? 'en-IN';
  const keytermsConsent = prefs?.keytermsConsent ?? false;
  const selectedSpeaker =
    prefs?.voiceByLanguage?.[language] ?? DEFAULT_SPEAKER_BY_LANGUAGE[language];
  const t = TRANSLATIONS[language];

  const [cameraState, setCameraState] = useState<CameraState>('initializing');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [turnState, setTurnState] = useState<TurnState>('IDLE');
  const [autoDetectLanguage, setAutoDetectLanguage] = useState<boolean>(true);
  const [partialTranscript, setPartialTranscript] = useState<string>('');
  const [finalTranscript, setFinalTranscript] = useState<string>('');
  const [vadActive, setVadActive] = useState<boolean>(false);

  const [coachingMessage, setCoachingMessage] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    kind: 'info' | 'warning' | 'error';
    message: string;
  } | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine === false : false,
  );
  const [workerMode, setWorkerMode] = useState<'live' | 'demo_only'>('live');
  const [hasSarvam, setHasSarvam] = useState<boolean>(true);
  const [hasGemini, setHasGemini] = useState<boolean>(true);
  const [quotaExhaustedMode, setQuotaExhaustedMode] = useState<boolean>(false);

  const [activeResult, setActiveResult] = useState<ActiveResult | null>(null);
  const [lastSpokenText, setLastSpokenText] = useState<string>('');
  const [spokenEngineLabel, setSpokenEngineLabel] = useState<string | null>(null);
  const [pendingReminder, setPendingReminder] = useState<SuggestedReminder | null>(null);
  const [reminderFeedback, setReminderFeedback] = useState<string | null>(null);

  const [scheduleModalOpen, setScheduleModalOpen] = useState<boolean>(false);
  // First-visit explainer. Skipped under browser automation (navigator.webdriver) so e2e tests start on the main screen.
  const [introOpen, setIntroOpen] = useState<boolean>(
    () => !hasSeenIntro() && !(typeof navigator !== 'undefined' && navigator.webdriver),
  );
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [showDebugOverlay, setShowDebugOverlay] = useState<boolean>(false);
  const [dataDeletedBanner, setDataDeletedBanner] = useState<string | null>(null);
  const [showFollowUpInput, setShowFollowUpInput] = useState<boolean>(false);
  const [followUpText, setFollowUpText] = useState<string>('');
  const [needsCloserRetry, setNeedsCloserRetry] = useState<boolean>(false);
  const [latestOcrResult, setLatestOcrResult] = useState<OcrResult | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const rollingFramesRef = useRef<SampledFrame[]>([]);
  const rollingOcrRef = useRef<OcrResult[]>([]);
  const ocrInFlightRef = useRef<boolean>(false);
  const rollingTimerRef = useRef<number | null>(null);
  const sttSessionRef = useRef<RealtimeSttSession | null>(null);
  const turnStateRef = useRef<TurnState>('IDLE');
  const speakingStartedAtRef = useRef<number>(0);
  const highEnergyCountRef = useRef<number>(0);
  const lastQuestionRef = useRef<string>('');
  const processingLockRef = useRef<boolean>(false);
  // Bumped whenever a sample-strip conversation should stop (dismiss, new sample, live question)
  const demoRunRef = useRef<number>(0);

  const updateTurnState = useCallback((next: TurnState) => {
    turnStateRef.current = next;
    setTurnState(next);
  }, []);

  useEffect(() => {
    void initializeAppStorage();
  }, []);

  useEffect(() => {
    let active = true;
    fetchHealth().then((health) => {
      if (!active) return;
      setWorkerMode(health.mode);
      setHasSarvam(health.hasSarvam);
      setHasGemini(health.hasGemini);
    });

    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      active = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Keep rear (or switched) camera active without continuously uploading frames
  useEffect(() => {
    let cancelled = false;

    async function startCamera() {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((tr) => tr.stop());
        cameraStreamRef.current = null;
      }

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        if (!cancelled) setCameraState('unavailable');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        cameraStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraState('active');
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraState('denied');
        } else {
          setCameraState('unavailable');
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((tr) => tr.stop());
        cameraStreamRef.current = null;
      }
    };
  }, [facingMode]);

  // Maintain temporary 5-frame rolling buffer (~1 fps) while LISTENING & run PaddleOCR on sampled frames
  useEffect(() => {
    if (turnState !== 'LISTENING' || cameraState !== 'active') {
      if (rollingTimerRef.current !== null) {
        window.clearInterval(rollingTimerRef.current);
        rollingTimerRef.current = null;
      }
      return;
    }

    const sampleRolling = () => {
      if (!videoRef.current || !canvasRef.current) return;
      const frame = captureFrameFromVideo(videoRef.current, canvasRef.current);
      if (!frame) return;
      rollingFramesRef.current = [...rollingFramesRef.current, frame].slice(-5);
      if (frame.metrics.hasGlare) {
        setCoachingMessage(t.tiltGlareCoach);
      } else if (frame.metrics.isBlurry) {
        setCoachingMessage(t.moveCloserCoach);
      } else {
        setCoachingMessage(null);
      }

      if (!ocrInFlightRef.current && !isOffline) {
        ocrInFlightRef.current = true;
        void runOcrOnFrame({ frameDataUrl: frame.dataUrl, language })
          .then((ocr) => {
            if (ocr) {
              setLatestOcrResult(ocr);
              rollingOcrRef.current = [...rollingOcrRef.current, ocr].slice(-3);
            }
          })
          .finally(() => {
            ocrInFlightRef.current = false;
          });
      }
    };

    sampleRolling();
    rollingTimerRef.current = window.setInterval(sampleRolling, 1000);

    return () => {
      if (rollingTimerRef.current !== null) {
        window.clearInterval(rollingTimerRef.current);
        rollingTimerRef.current = null;
      }
    };
  }, [cameraState, isOffline, language, t.moveCloserCoach, t.tiltGlareCoach, turnState]);

  const stopRealtimeSession = useCallback(async () => {
    if (sttSessionRef.current) {
      const s = sttSessionRef.current;
      sttSessionRef.current = null;
      await s.stop();
    }
    setVadActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopActiveAudioPlayback();
      void stopRealtimeSession();
    };
  }, [stopRealtimeSession]);

  /**
   * Primary Voice Output: Sarvam Bulbul v4 Flash (/api/tts) with native-script text & MP3 playback.
   * Falls back to device synthesis ONLY when offline or provider unavailable/exhausted.
   */
  const speakText = useCallback(
    async (
      text: string,
      pace = 0.85,
      options?: { langOverride?: SupportedLanguage; speakerOverride?: string },
    ) => {
      const targetLang = options?.langOverride ?? language;
      const targetSpeaker =
        options?.speakerOverride ??
        prefs?.voiceByLanguage?.[targetLang] ??
        DEFAULT_SPEAKER_BY_LANGUAGE[targetLang];

      if (!text.trim()) return;
      setLastSpokenText(text);
      speakingStartedAtRef.current = Date.now();
      updateTurnState('SPEAKING');

      const finishSpeakingState = () => {
        if (turnStateRef.current === 'SPEAKING') {
          updateTurnState(sttSessionRef.current ? 'LISTENING' : 'IDLE');
        }
      };

      if (isOffline || !hasSarvam || quotaExhaustedMode) {
        await speakWithBrowserSynthesisFallback(text, targetLang, pace);
        setSpokenEngineLabel('Device Voice (Offline/Demo Fallback)');
        finishSpeakingState();
        return;
      }

      try {
        const tts = await synthesizeSpeech({
          text,
          language: targetLang,
          pace,
          speaker: targetSpeaker,
        });
        // Check if interrupted while TTS request was in flight
        if (turnStateRef.current !== 'SPEAKING') return;
        setSpokenEngineLabel(`Sarvam Bulbul v4 (${tts.speaker}, ${pace}x)`);
        await playBase64Mp3(tts.audioBase64);
        finishSpeakingState();
        return;
      } catch (err) {
        if (isQuotaOrUnavailableError(err)) {
          setQuotaExhaustedMode(true);
        }
      }

      if (turnStateRef.current === 'SPEAKING') {
        await speakWithBrowserSynthesisFallback(text, targetLang, pace);
        setSpokenEngineLabel('Device Voice (Fallback)');
        finishSpeakingState();
      }
    },
    [hasSarvam, isOffline, language, prefs?.voiceByLanguage, quotaExhaustedMode, updateTurnState],
  );

  const handleConfirmReminder = useCallback(
    async (candidate: SuggestedReminder, confirmedVia: 'button' | 'voice') => {
      const notificationId = Math.floor(1000 + Math.random() * 90000);
      const reminderRecord: MedicationReminder = {
        medicineName: candidate.medicineName,
        writtenTiming: candidate.writtenTiming,
        time24h: candidate.suggestedTime24,
        humanTimeLabel: candidate.humanTimeLabel,
        enabled: true,
        confirmedByUser: true,
        confirmedVia,
        notificationId,
        createdAt: new Date().toISOString(),
      };

      await db.reminders.add(reminderRecord);
      const scheduleOutcome = await scheduleConfirmedReminder(reminderRecord);

      const feedback = t.reminderSavedFeedback
        .replace('{medicine}', candidate.medicineName)
        .replace('{time}', candidate.humanTimeLabel);

      setPendingReminder(null);
      setReminderFeedback(
        scheduleOutcome === 'scheduled_capacitor'
          ? `${feedback} (Android notification scheduled)`
          : feedback,
      );
      void speakText(feedback, 0.85);
    },
    [speakText, t.reminderSavedFeedback],
  );

  /** Family Alert: open WhatsApp with a ready message in the family member's language (one tap to send). */
  const handleFamilyAlert = useCallback(
    (speechLanguage?: SupportedLanguage) => {
      const lang = speechLanguage ?? language;
      const tt = TRANSLATIONS[lang];
      if (!activeResult || !shouldOfferFamilyAlert(activeResult.verification)) return;
      const contact = prefs?.familyContact;
      const link = contact
        ? buildWhatsAppLink(
            contact,
            buildFamilyAlertMessage(activeResult.verification, activeResult.extraction, contact.language),
          )
        : null;
      if (!contact || !link) {
        setStatusBanner({ kind: 'warning', message: tt.familyAlertNoContact });
        setDrawerOpen(true);
        void speakText(tt.familyAlertNoContact, 0.85, { langOverride: lang });
        return;
      }
      const opened = window.open(link, '_blank', 'noopener');
      const said = tt.familyAlertOpened.replace('{name}', contact.name);
      setStatusBanner({
        kind: 'info',
        message: opened === null ? `${tt.familyAlertBtn}: WhatsApp → ${contact.name}` : said,
      });
      void speakText(said, 0.85, { langOverride: lang });
    },
    [activeResult, language, prefs?.familyContact, speakText],
  );

  const handleFinalUtterance = useCallback(
    async (
      transcript: string,
      explicitFrames?: string[],
      spoken?: { language?: string; confidence?: number },
    ) => {
      if (processingLockRef.current) return;
      processingLockRef.current = true;

      try {
        const cleaned = transcript.trim();
        if (!cleaned || cleaned.length < 2) {
          updateTurnState('IDLE');
          setStatusBanner({ kind: 'warning', message: t.clarifySpeechPrompt });
          void speakText(t.clarifySpeechPrompt, 0.85);
          return;
        }

        // Answer in the language the user just spoke (or typed); switch the app to it as well
        const detectedLanguage = autoDetectLanguage
          ? detectSpokenLanguage(cleaned, spoken?.language, spoken?.confidence)
          : null;
        const lang: SupportedLanguage = detectedLanguage ?? language;
        const tt = TRANSLATIONS[lang];
        if (detectedLanguage && detectedLanguage !== language) {
          void setLanguagePreference(detectedLanguage);
        }

        setFinalTranscript(cleaned);
        setPartialTranscript('');
        updateTurnState('PROCESSING');

        const intent = classifyVoiceIntent(cleaned, lang, Boolean(pendingReminder));

        if (intent.type === 'confirm_yes' && pendingReminder) {
          await handleConfirmReminder(pendingReminder, 'voice');
          return;
        }

        if (intent.type === 'confirm_no' && pendingReminder) {
          setPendingReminder(null);
          setStatusBanner({ kind: 'info', message: 'Reminder was not saved.' });
          updateTurnState('IDLE');
          return;
        }

        if (intent.type === 'family_alert' && activeResult) {
          updateTurnState('IDLE');
          handleFamilyAlert(lang);
          return;
        }

        if (intent.type === 'unsafe_request') {
          setStatusBanner({ kind: 'error', message: intent.refusalMessage });
          void speakText(intent.refusalMessage, 0.85, { langOverride: lang });
          return;
        }

        if (intent.type === 'tonights_schedule') {
          const { summaryText } = buildTonightsScheduleSpeech(prescriptions, lang);
          setScheduleModalOpen(true);
          void speakText(summaryText, 0.85, { langOverride: lang });
          return;
        }

        // Document-related question: pick up to 3 readable frames from the 5-frame rolling buffer
        const frames =
          explicitFrames ??
          selectSharpestFrames(rollingFramesRef.current, 3);

        if (frames.length === 0) {
          updateTurnState('ERROR');
          setStatusBanner({
            kind: 'warning',
            message:
              cameraState === 'denied'
                ? tt.cameraDenied
                : 'No camera frames captured. Try Demo Mode below.',
          });
          return;
        }

        lastQuestionRef.current = cleaned;
        updateTurnState('ANALYZING');

        try {
          // Ensure OCR runs on the sharpest frame if live rolling OCR hasn't populated yet
          let ocrResults = [...rollingOcrRef.current];
          if (ocrResults.length === 0 && frames[0]) {
            const singleOcr = await runOcrOnFrame({ frameDataUrl: frames[0], language: lang });
            if (singleOcr) {
              ocrResults = [singleOcr];
              setLatestOcrResult(singleOcr);
            }
          }

          const extracted = await analyzeDocument({
            frames,
            question: cleaned,
            language: lang,
            ...(ocrResults.length > 0 ? { ocr_results: ocrResults } : {}),
          });

          const anyCriticalUnclear = ['medicine_name', 'brand_name', 'strength_value'].some(
            (f) => extracted.field_readability[f] === 'unclear',
          );

          const requestedSlot = extractRequestedSlot(cleaned);
          const verification = await verifyExtraction({
            extracted,
            savedPrescriptions: prescriptions,
            ...(ocrResults.length > 0 ? { ocrResults } : {}),
            ...(requestedSlot ? { requestedSlot } : {}),
          });

          const illegibleText =
            anyCriticalUnclear || verification.reasonCode === 'CRITICAL_FIELDS_UNREADABLE';
          setNeedsCloserRetry(illegibleText);
          if (illegibleText) {
            setCoachingMessage(tt.moveCloserCoach);
          }

          setActiveResult({
            extraction: extracted,
            verification,
            isDemo: false,
            demoImageUrl: null,
            askedQuestion: cleaned,
          });
          setReminderFeedback(null);
          updateTurnState('GENERATING_RESPONSE');

          const wrongSlotSpeech = buildWrongSlotSpeech(verification, lang);
          if (wrongSlotSpeech) {
            setPendingReminder(null);
            void speakText(wrongSlotSpeech, 0.85, { langOverride: lang });
          } else if (verification.suggestedReminder && extracted.document_type === 'prescription') {
            setPendingReminder(verification.suggestedReminder);
            const askText = `${extracted.plain_explanation_native_script} ${tt.reminderAskTemplate
              .replace('{timing}', verification.suggestedReminder.writtenTiming)
              .replace('{time}', verification.suggestedReminder.humanTimeLabel)}`;
            void speakText(askText, 0.85, { langOverride: lang });
          } else if (redReasonText(verification, lang)) {
            // Say exactly why and what to do next, not a generic "Unable to verify"
            setPendingReminder(null);
            const reason = redReasonText(verification, lang)!;
            void speakText(`${reason.label}. ${extracted.plain_explanation_native_script} ${reason.hint}`, 0.85, {
              langOverride: lang,
            });
          } else {
            setPendingReminder(null);
            const verdictPrefix =
              verification.verdict === 'green'
                ? tt.verdictGreen
                : verification.verdict === 'amber'
                  ? tt.verdictAmber
                  : verification.verdict === 'red'
                    ? tt.verdictRed
                    : tt.verdictLab;
            void speakText(`${verdictPrefix}. ${extracted.plain_explanation_native_script}`, 0.85, { langOverride: lang });
          }
        } catch (err) {
          // NEVER silently replace failed live AI responses with synthetic demo results.
          updateTurnState('ERROR');
          if (isQuotaOrUnavailableError(err)) {
            setQuotaExhaustedMode(true);
            setDrawerOpen(true);
            setStatusBanner({ kind: 'warning', message: tt.quotaFallbackBanner });
            void speakText(tt.quotaFallbackBanner, 0.85, { langOverride: lang });
          } else if (err instanceof ApiError && err.code === 'SCHEMA_VALIDATION_FAILED') {
            const safeFailMsg =
              'Unable to verify safely because the label structure could not be confirmed. Please check with a registered pharmacist.';
            setStatusBanner({ kind: 'error', message: safeFailMsg });
            void speakText(safeFailMsg, 0.85, { langOverride: lang });
          } else {
            const msg =
              err instanceof Error
                ? err.message
                : 'Unable to verify right now. Please check with a registered pharmacist.';
            setStatusBanner({ kind: 'error', message: msg });
            void speakText(msg, 0.85, { langOverride: lang });
          }
        }
      } finally {
        processingLockRef.current = false;
      }
    },
    [
      activeResult,
      autoDetectLanguage,
      cameraState,
      handleConfirmReminder,
      handleFamilyAlert,
      language,
      pendingReminder,
      prescriptions,
      speakText,
      t,
      updateTurnState,
    ],
  );

  const startRealtimeListening = useCallback(async () => {
    demoRunRef.current += 1;
    setStatusBanner(null);
    setCoachingMessage(null);
    setDataDeletedBanner(null);
    setNeedsCloserRetry(false);
    setPartialTranscript('');
    setFinalTranscript('');
    rollingFramesRef.current = [];
    // Drop OCR from any previous label so it is never cross-checked against a new one
    rollingOcrRef.current = [];
    setLatestOcrResult(null);
    highEnergyCountRef.current = 0;

    if (isOffline) {
      updateTurnState('ERROR');
      setDrawerOpen(true);
      setStatusBanner({ kind: 'warning', message: t.offlineBanner });
      void speakText(t.offlineBanner, 0.85);
      return;
    }

    if (!hasSarvam || quotaExhaustedMode) {
      updateTurnState('ERROR');
      setDrawerOpen(true);
      setStatusBanner({ kind: 'warning', message: t.quotaFallbackBanner });
      return;
    }

    // Stop any currently playing TTS if user starts a new turn / interrupts
    stopActiveAudioPlayback();
    await stopRealtimeSession();
    updateTurnState('CONNECTING');

    const consentedTerms = await buildConsentedKeyterms(prescriptions, keytermsConsent);
    const session = new RealtimeSttSession({
      onSessionBegin: () => {
        if (turnStateRef.current === 'CONNECTING') {
          updateTurnState('LISTENING');
        }
      },
      onVadSpeechStart: () => {
        setVadActive(true);
        // Barge-in: if user starts speaking during playback, stop audio & process new question
        if (turnStateRef.current === 'SPEAKING') {
          stopActiveAudioPlayback();
          setPartialTranscript('');
          setFinalTranscript('');
          updateTurnState('LISTENING');
        }
      },
      onVadSpeechEnd: () => {
        setVadActive(false);
      },
      onPartialTranscript: (text) => {
        if (turnStateRef.current === 'SPEAKING') {
          stopActiveAudioPlayback();
          updateTurnState('LISTENING');
        }
        setPartialTranscript(text);
      },
      onFinalTranscript: (text, detectedLanguage, languageConfidence) => {
        setVadActive(false);
        if (text.trim()) {
          void handleFinalUtterance(text, undefined, {
            language: detectedLanguage,
            confidence: languageConfidence,
          });
        }
      },
      onError: (err) => {
        if (err.isFatal) {
          if (err.statusCode === 429 || err.code === 'QUOTA_EXHAUSTED') {
            setQuotaExhaustedMode(true);
            setDrawerOpen(true);
            setStatusBanner({ kind: 'warning', message: t.quotaFallbackBanner });
          } else {
            setStatusBanner({ kind: 'error', message: err.message });
          }
          updateTurnState('ERROR');
          void stopRealtimeSession();
        }
      },
      onClose: (code) => {
        if (code === 1003) {
          setQuotaExhaustedMode(true);
          setDrawerOpen(true);
          setStatusBanner({ kind: 'warning', message: t.quotaFallbackBanner });
          updateTurnState('ERROR');
        } else if (turnStateRef.current === 'LISTENING' || turnStateRef.current === 'CONNECTING') {
          updateTurnState('IDLE');
        }
      },
    });

    sttSessionRef.current = session;

    try {
      await session.start({
        language: autoDetectLanguage ? 'auto' : language,
        keyterms: consentedTerms,
        onLocalSpeechEnergy: (rms) => {
          // Local echo-cancelled barge-in guard during playback (after 400ms grace period)
          if (
            turnStateRef.current === 'SPEAKING' &&
            Date.now() - speakingStartedAtRef.current > 400
          ) {
            if (rms > 0.06) {
              highEnergyCountRef.current += 1;
              if (highEnergyCountRef.current >= 2) {
                highEnergyCountRef.current = 0;
                stopActiveAudioPlayback();
                setPartialTranscript('');
                updateTurnState('LISTENING');
              }
            } else {
              highEnergyCountRef.current = 0;
            }
          }
        },
      });
      if (turnStateRef.current === 'CONNECTING') {
        updateTurnState('LISTENING');
      }
    } catch (err) {
      await stopRealtimeSession();
      const msg = err instanceof Error ? err.message : 'Unable to start voice session';
      if (/denied|notallowed|permission/i.test(msg)) {
        setStatusBanner({
          kind: 'warning',
          message:
            'Microphone permission denied. You can type a question below or use Synthetic Demo Mode.',
        });
        setShowFollowUpInput(true);
      } else {
        setStatusBanner({ kind: 'error', message: msg });
      }
      setDrawerOpen(true);
      updateTurnState('ERROR');
    }
  }, [
    autoDetectLanguage,
    handleFinalUtterance,
    isOffline,
    keytermsConsent,
    language,
    prescriptions,
    quotaExhaustedMode,
    speakText,
    stopRealtimeSession,
    t.offlineBanner,
    t.quotaFallbackBanner,
    updateTurnState,
    hasSarvam,
  ]);

  const handleMicButtonClick = useCallback(async () => {
    if (turnState === 'SPEAKING') {
      // Barge-in via button tap: interrupt playback and listen immediately
      stopActiveAudioPlayback();
      if (sttSessionRef.current) {
        updateTurnState('LISTENING');
      } else {
        await startRealtimeListening();
      }
      return;
    }

    if (turnState === 'LISTENING' || turnState === 'CONNECTING') {
      // End current utterance cleanly: if we have a partial transcript, process it; else stop session
      const candidateText = finalTranscript.trim() || partialTranscript.trim();
      sttSessionRef.current?.endTurn();
      await stopRealtimeSession();
      if (candidateText) {
        await handleFinalUtterance(candidateText);
      } else {
        updateTurnState('IDLE');
      }
      return;
    }

    await startRealtimeListening();
  }, [
    finalTranscript,
    handleFinalUtterance,
    partialTranscript,
    startRealtimeListening,
    stopRealtimeSession,
    turnState,
    updateTurnState,
  ]);

  const handleRetryCloserView = useCallback(async () => {
    if (cameraState !== 'active') return;
    stopActiveAudioPlayback();
    setStatusBanner(null);
    setCoachingMessage(t.moveCloserCoach);
    updateTurnState('LISTENING');
    // Force fresh OCR on the new close-up frames instead of reusing the blurry view's OCR
    rollingOcrRef.current = [];

    const sampledFrames: SampledFrame[] = [];
    for (let i = 0; i < 3; i++) {
      if (videoRef.current && canvasRef.current) {
        const frame = captureFrameFromVideo(videoRef.current, canvasRef.current);
        if (frame) sampledFrames.push(frame);
      }
      if (i < 2) {
        await new Promise((r) => setTimeout(r, 700));
      }
    }

    const sharpest = selectSharpestFrames(sampledFrames, 3);
    await handleFinalUtterance(
      lastQuestionRef.current || 'Verify this medicine label clearly.',
      sharpest,
    );
  }, [cameraState, handleFinalUtterance, t.moveCloserCoach, updateTurnState]);

  const handleRunDemoScenario = useCallback(
    async (scenario: DemoScenario) => {
      const runId = ++demoRunRef.current;
      stopActiveAudioPlayback();
      await stopRealtimeSession();
      setStatusBanner(null);
      setCoachingMessage(null);
      setDataDeletedBanner(null);

      const extracted = scenario.extractionByLanguage(language);
      const question = scenario.syntheticQuestion[language];
      // Sample strips always use their own synthetic records so the demo is predictable for every visitor
      const baseline = scenario.syntheticSavedPrescriptions;
      const verification = await verifyExtraction({
        extracted,
        savedPrescriptions: baseline,
        ...(scenario.requestedSlot ? { requestedSlot: scenario.requestedSlot } : {}),
      });

      setActiveResult({
        extraction: extracted,
        verification,
        isDemo: true,
        demoImageUrl: scenario.syntheticSvgDataUrl,
        askedQuestion: question,
      });
      setReminderFeedback(null);

      let answerText: string;
      const wrongSlotSpeech = buildWrongSlotSpeech(verification, language);
      if (wrongSlotSpeech) {
        setPendingReminder(null);
        answerText = wrongSlotSpeech;
      } else if (verification.suggestedReminder && extracted.document_type === 'prescription') {
        setPendingReminder(verification.suggestedReminder);
        answerText = `${extracted.plain_explanation_native_script} ${t.reminderAskTemplate
          .replace('{timing}', verification.suggestedReminder.writtenTiming)
          .replace('{time}', verification.suggestedReminder.humanTimeLabel)}`;
      } else {
        setPendingReminder(null);
        answerText = extracted.plain_explanation_native_script;
      }

      // A short spoken conversation: the elder's question in a second voice, then DrishtiVani's answer
      if (isOffline || !hasSarvam || quotaExhaustedMode) {
        // Device voice cannot queue two utterances reliably, so say both in one
        void speakText(`${question} … ${answerText}`, 0.85);
        return;
      }
      // A different person from the answering voice (e.g. Chetan asks, Chaitra answers)
      const answerPerson = selectedSpeaker.split('_')[0];
      const questionVoice =
        DEFAULT_VOICES_BY_LANGUAGE[language].find((v) => v.id.split('_')[0] !== answerPerson)?.id ??
        DEFAULT_VOICES_BY_LANGUAGE[language].find((v) => v.id !== selectedSpeaker)?.id;
      await speakText(question, 0.9, questionVoice ? { speakerOverride: questionVoice } : undefined);
      if (demoRunRef.current !== runId) return;
      void speakText(answerText, 0.85);
    },
    [
      hasSarvam,
      isOffline,
      language,
      quotaExhaustedMode,
      selectedSpeaker,
      speakText,
      stopRealtimeSession,
      t.reminderAskTemplate,
    ],
  );

  const handleDeleteAllData = useCallback(async () => {
    stopActiveAudioPlayback();
    await stopRealtimeSession();
    await deleteAllLocalData();
    setActiveResult(null);
    setPendingReminder(null);
    setReminderFeedback(null);
    setStatusBanner(null);
    updateTurnState('IDLE');
    setDataDeletedBanner(t.dataDeletedConfirm);
  }, [stopRealtimeSession, t.dataDeletedConfirm, updateTurnState]);

  const handleOpenTonightsSchedule = useCallback(async () => {
    setScheduleModalOpen(true);
    const { summaryText } = buildTonightsScheduleSpeech(prescriptions, language);
    void speakText(summaryText, 0.85);
  }, [language, prescriptions, speakText]);

  const handleFollowUpSubmit = async () => {
    const q = followUpText.trim();
    if (!q) return;
    setFollowUpText('');
    setShowFollowUpInput(false);
    await handleFinalUtterance(q, selectSharpestFrames(rollingFramesRef.current, 3));
  };

  return (
    <div className="relative min-h-dvh w-full bg-[#FBF7EF] text-white flex flex-col overflow-x-hidden">
      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

      <main className="relative z-10 mx-auto flex w-full max-w-2xl flex-1 flex-col justify-between gap-4 px-4 py-4">
        {/* Minimal Elder Top Bar */}
        <header className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <h1 className="truncate text-[28px] font-extrabold tracking-tight text-white">
                {t.appName}
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="about-btn"
                aria-label="About DrishtiVani"
                onClick={() => setIntroOpen(true)}
                className="min-h-[52px] min-w-[52px] inline-flex items-center justify-center rounded-full border-2 border-slate-500 bg-slate-900/90 text-white hover:border-emerald-300"
              >
                <Info className="h-6 w-6 text-emerald-300" aria-hidden="true" />
              </button>
              {showDebugOverlay && (
                <span
                  data-testid="turn-state-badge"
                  className="rounded-full border-2 border-sky-400 bg-sky-950/90 px-3 py-1.5 text-sm font-extrabold tracking-wide text-sky-200"
                >
                  {turnState === 'ANALYZING'
                    ? 'ANALYZING CAMERA'
                    : turnState === 'GENERATING_RESPONSE'
                      ? 'GENERATING RESPONSE'
                      : turnState}
                </span>
              )}

              <button
                type="button"
                data-testid="caregiver-drawer-toggle"
                aria-expanded={drawerOpen}
                aria-label={t.caregiverAndDemo}
                onClick={() => setDrawerOpen(true)}
                className="min-h-[52px] inline-flex items-center gap-2 rounded-full border-2 border-slate-500 bg-slate-900/90 px-4 py-2 text-lg font-extrabold text-white hover:border-amber-300"
              >
                <SlidersHorizontal className="h-5 w-5 text-amber-300" aria-hidden="true" />
                <span>{t.nativeName}</span>
              </button>
            </div>
          </div>

          {isOffline && (
            <div
              data-testid="offline-banner"
              className="flex items-center gap-3 rounded-2xl border-2 border-amber-400 bg-amber-950/95 px-4 py-3 text-xl font-bold text-amber-200"
            >
              <WifiOff className="h-7 w-7 shrink-0" aria-hidden="true" />
              <span>{t.offlineBanner}</span>
            </div>
          )}

          {showDebugOverlay && (workerMode === 'demo_only' || quotaExhaustedMode) && !isOffline && (
            <div
              data-testid="quota-or-demo-banner"
              className="flex items-center gap-3 rounded-2xl border-2 border-amber-400 bg-amber-950/95 px-4 py-3 text-lg font-bold text-amber-200"
            >
              <AlertCircle className="h-6 w-6 shrink-0" aria-hidden="true" />
              <span>
                {hasSarvam && !hasGemini && !quotaExhaustedMode
                  ? 'Sarvam Voice is live. Add GEMINI_API_KEY for live camera extraction, or use Demo Mode.'
                  : t.quotaFallbackBanner}
              </span>
            </div>
          )}

          {coachingMessage && (
            <div
              data-testid="coaching-banner"
              role="status"
              className="rounded-2xl border-2 border-yellow-300 bg-yellow-950/95 px-4 py-3 text-2xl font-extrabold text-yellow-200"
            >
              {coachingMessage}
            </div>
          )}

          {(partialTranscript || finalTranscript) && (showDebugOverlay || turnState === 'LISTENING') && (
            <div
              data-testid="live-transcript-box"
              className="rounded-2xl border-2 border-sky-400 bg-slate-950/90 px-4 py-3 text-xl text-sky-100"
            >
              {showDebugOverlay && (
                <span className="font-extrabold text-sky-300">
                  {vadActive ? 'Listening (VAD): ' : 'Heard: '}
                </span>
              )}
              <span>{partialTranscript || finalTranscript}</span>
            </div>
          )}

          {statusBanner && (
            <div
              data-testid="status-banner"
              role="status"
              className={`flex items-start gap-3 rounded-2xl border-2 px-4 py-3 text-xl font-bold ${
                statusBanner.kind === 'error'
                  ? 'border-rose-400 bg-rose-950/95 text-rose-100'
                  : statusBanner.kind === 'warning'
                    ? 'border-amber-400 bg-amber-950/95 text-amber-100'
                    : 'border-sky-400 bg-sky-950/95 text-sky-100'
              }`}
            >
              <ShieldAlert className="h-7 w-7 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{statusBanner.message}</span>
            </div>
          )}
        </header>

        {/* Framed live camera: a window on the page instead of a dark full-screen backdrop */}
        <section
          data-testid="camera-status-badge"
          title={
            cameraState === 'active'
              ? t.cameraActive
              : cameraState === 'denied'
                ? t.cameraDenied
                : t.cameraUnavailable
          }
          aria-label={cameraState === 'active' ? t.cameraActive : t.cameraUnavailable}
          className={`relative h-[34vh] min-h-[220px] w-full overflow-hidden rounded-3xl border-4 bg-slate-800 ${
            cameraState === 'active' ? 'border-slate-600' : 'border-rose-400'
          }`}
        >
          <video
            ref={videoRef}
            data-testid="live-camera-video"
            autoPlay
            playsInline
            muted
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
              cameraState === 'active' ? 'opacity-100' : 'opacity-0'
            }`}
          />
          {cameraState !== 'active' && (
            <div className="absolute inset-0 flex items-center justify-center gap-3 p-6 text-center text-xl font-bold text-slate-300">
              <CameraOff className="h-8 w-8 shrink-0" aria-hidden="true" />
              <span>{cameraState === 'denied' ? t.cameraDenied : t.cameraUnavailable}</span>
            </div>
          )}
          {/* Live PaddleOCR detection boxes: shown during every live camera turn, not only in debug mode */}
          {(showDebugOverlay ||
            (cameraState === 'active' &&
              (turnState === 'LISTENING' ||
                turnState === 'PROCESSING' ||
                turnState === 'ANALYZING' ||
                turnState === 'GENERATING_RESPONSE' ||
                (turnState === 'SPEAKING' && activeResult !== null && !activeResult.isDemo)))) && (
            <OcrOverlay ocrResult={latestOcrResult} />
          )}
        </section>

        {/* Center: Verdict Card or Clean Camera Framing Guide */}
        <div className="my-auto space-y-4">
          {activeResult ? (
            <VerdictCard
              language={language}
              extraction={activeResult.extraction}
              verification={activeResult.verification}
              isDemo={activeResult.isDemo}
              askedQuestion={activeResult.askedQuestion ?? null}
              onFamilyAlert={() => handleFamilyAlert()}
              demoImageUrl={activeResult.demoImageUrl}
              spokenEngineLabel={spokenEngineLabel}
              showDebugInfo={showDebugOverlay}
              pendingReminder={pendingReminder}
              reminderFeedback={reminderFeedback}
              needsCloserRetry={needsCloserRetry}
              onRetryCloserView={() => void handleRetryCloserView()}
              onRepeatSlower={() => {
                if (lastSpokenText) {
                  void speakText(lastSpokenText, 0.7);
                }
              }}
              onAskFollowUp={() => setShowFollowUpInput((v) => !v)}
              onConfirmReminder={() => {
                if (pendingReminder) {
                  void handleConfirmReminder(pendingReminder, 'button');
                }
              }}
              onDeclineReminder={() => setPendingReminder(null)}
              onDismiss={() => {
                demoRunRef.current += 1;
                stopActiveAudioPlayback();
                setActiveResult(null);
                setLatestOcrResult(null);
                setPendingReminder(null);
                updateTurnState('IDLE');
              }}
            />
          ) : (
            <div className="rounded-3xl border-2 border-dashed border-white/30 bg-black/30 px-6 py-8 text-center backdrop-blur-[2px]">
              <p className="text-[28px] leading-snug font-bold text-white">
                {turnState === 'CONNECTING'
                  ? t.processingText
                  : turnState === 'LISTENING'
                    ? t.listeningHold
                    : turnState === 'PROCESSING' || turnState === 'ANALYZING'
                      ? t.processingText
                      : t.holdSteadySpeak}
              </p>
            </div>
          )}

          {showFollowUpInput && (
            <div className="flex gap-2 rounded-2xl border-2 border-sky-400 bg-slate-900 p-3">
              <input
                type="text"
                data-testid="followup-text-input"
                value={followUpText}
                onChange={(e) => setFollowUpText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleFollowUpSubmit();
                }}
                placeholder={t.speakQuestionPlaceholder}
                className="flex-1 min-h-[52px] rounded-xl border border-slate-600 bg-slate-950 px-4 text-xl text-white"
              />
              <button
                type="button"
                data-testid="followup-send-btn"
                onClick={() => void handleFollowUpSubmit()}
                aria-label="Send question"
                className="min-h-[52px] min-w-[56px] rounded-xl bg-sky-400 px-4 text-black font-extrabold"
              >
                <Send className="h-7 w-7 mx-auto" />
              </button>
            </div>
          )}
        </div>

        {/* Bottom: Only Two Oversized Elder Controls */}
        <footer className="pb-2">
          <div className="flex flex-col items-center gap-3">
            <button
              type="button"
              data-testid="tap-and-speak-btn"
              onClick={() => void handleMicButtonClick()}
              disabled={
                turnState === 'PROCESSING' ||
                turnState === 'ANALYZING' ||
                turnState === 'GENERATING_RESPONSE'
              }
              className={`min-h-[112px] min-w-[112px] w-full max-w-sm rounded-full border-4 px-6 py-4 flex items-center justify-center gap-4 text-[28px] font-extrabold shadow-2xl transition-transform active:scale-95 ${
                turnState === 'LISTENING' || turnState === 'CONNECTING'
                  ? 'border-amber-200 bg-amber-400 text-black animate-pulse'
                  : turnState === 'PROCESSING' ||
                      turnState === 'ANALYZING' ||
                      turnState === 'GENERATING_RESPONSE'
                    ? 'border-slate-500 bg-slate-700 text-slate-200 cursor-wait'
                    : turnState === 'SPEAKING'
                      ? 'border-sky-200 bg-sky-400 text-black'
                      : 'border-sky-200 bg-sky-400 text-black hover:bg-sky-100'
              }`}
            >
              {turnState === 'LISTENING' || turnState === 'CONNECTING' ? (
                <>
                  <Square className="h-10 w-10 shrink-0 fill-current" aria-hidden="true" />
                  <span>{t.stopAndAsk}</span>
                </>
              ) : turnState === 'SPEAKING' ? (
                <>
                  <Mic className="h-11 w-11 shrink-0" aria-hidden="true" />
                  <span>{t.tapAndSpeak}</span>
                </>
              ) : (
                <>
                  <Mic className="h-11 w-11 shrink-0" aria-hidden="true" />
                  <span>
                    {turnState === 'PROCESSING' ||
                    turnState === 'ANALYZING' ||
                    turnState === 'GENERATING_RESPONSE'
                      ? t.processingText
                      : t.tapAndSpeak}
                  </span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="tonights-schedule-btn"
              onClick={() => void handleOpenTonightsSchedule()}
              className="w-full max-w-sm min-h-[64px] inline-flex items-center justify-center gap-3 rounded-2xl border-2 border-sky-400 bg-slate-900/95 px-5 py-3 text-2xl font-extrabold text-sky-200 hover:bg-slate-800"
            >
              <Moon className="h-7 w-7" aria-hidden="true" />
              <span>{t.tonightsSchedule}</span>
            </button>
          </div>
        </footer>
      </main>

      <CaregiverDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        language={language}
        onSelectLanguage={(code) => void setLanguagePreference(code)}
        autoDetectLanguage={autoDetectLanguage}
        onToggleAutoDetectLanguage={setAutoDetectLanguage}
        showDebugOverlay={showDebugOverlay}
        onToggleDebugOverlay={setShowDebugOverlay}
        cameraActive={cameraState === 'active'}
        facingMode={facingMode}
        onSwitchCamera={() =>
          setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
        }
        prescriptions={prescriptions}
        reminders={reminders}
        keytermsConsent={keytermsConsent}
        selectedSpeaker={selectedSpeaker}
        onSelectSpeaker={(speakerId) => void setVoiceForLanguage(language, speakerId)}
        onPreviewSpeaker={(speakerId) =>
          void speakText(SAMPLE_GREETING_BY_LANGUAGE[language], 0.85, {
            speakerOverride: speakerId,
          })
        }
        onToggleKeytermsConsent={(consent) => void updatePreferences({ keytermsConsent: consent })}
        onRunDemoScenario={(scenario) => void handleRunDemoScenario(scenario)}
        onAddPrescription={async (rx) => {
          await db.prescriptions.add(rx);
        }}
        onLoadSampleRecords={async () => {
          await seedSamplePrescriptions();
        }}
        onDeleteAllLocalData={handleDeleteAllData}
        dataDeletedBanner={dataDeletedBanner}
        familyContact={prefs?.familyContact ?? null}
        onSaveFamilyContact={async (contact) => {
          await updatePreferences({ familyContact: contact });
        }}
      />

      <JudgeIntro
        open={introOpen}
        language={language}
        onSelectLanguage={(code) => void setLanguagePreference(code)}
        onRunScenario={(scenario) => {
          markIntroSeen();
          setIntroOpen(false);
          void handleRunDemoScenario(scenario);
        }}
        onClose={() => {
          markIntroSeen();
          setIntroOpen(false);
        }}
      />

      <TonightsScheduleModal
        open={scheduleModalOpen}
        language={language}
        prescriptions={prescriptions}
        reminders={reminders}
        onRepeatSlower={(txt) => void speakText(txt, 0.7)}
        onClose={() => setScheduleModalOpen(false)}
      />
    </div>
  );
}

export default App;
