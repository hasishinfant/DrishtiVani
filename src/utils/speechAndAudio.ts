import type { SupportedLanguage } from '../../shared/types.ts';

export interface SupportedAudioFormat {
  mimeType: string;
  extension: 'webm' | 'mp4';
}

let activeAudioElement: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeResolve: ((completed: boolean) => void) | null = null;
const queuedAudioChunks: Array<{ base64: string; resolve: (ok: boolean) => void }> = [];

/**
 * Immediately stops any currently playing Sarvam TTS audio, clears all queued audio chunks,
 * and cancels fallback synthesis (barge-in support).
 */
export function stopActiveAudioPlayback(): void {
  while (queuedAudioChunks.length > 0) {
    const item = queuedAudioChunks.shift();
    item?.resolve(false);
  }
  if (activeAudioElement) {
    try {
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudioElement = null;
  }
  if (activeAudioUrl) {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {
      // ignore
    }
    activeAudioUrl = null;
  }
  if (activeResolve) {
    const r = activeResolve;
    activeResolve = null;
    r(false);
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

/**
 * Uses MediaRecorder.isTypeSupported() to select audio/webm or audio/mp4 fallback,
 * preserving the actual MIME type.
 */
export function pickSupportedAudioMimeType(): SupportedAudioFormat {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return { mimeType: 'audio/webm', extension: 'webm' };
  }

  const candidates: SupportedAudioFormat[] = [
    { mimeType: 'audio/webm;codecs=opus', extension: 'webm' },
    { mimeType: 'audio/webm', extension: 'webm' },
    { mimeType: 'audio/mp4;codecs=mp4a.40.2', extension: 'mp4' },
    { mimeType: 'audio/mp4', extension: 'mp4' },
  ];

  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
      return candidate;
    }
  }

  return { mimeType: 'audio/webm', extension: 'webm' };
}

/**
 * Decodes base64 audio payload (such as Sarvam Bulbul v4 Flash `audios[0]`) to a Blob before playback.
 */
export function decodeBase64AudioToBlob(base64: string, mimeType = 'audio/mpeg'): Blob {
  const cleaned = base64.replace(/^data:audio\/[a-zA-Z0-9.+-]+;base64,/, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

/**
 * Fallback-only device speech synthesis used ONLY when offline or provider quota/keys are unavailable.
 */
export function speakWithBrowserSynthesisFallback(
  text: string,
  language: SupportedLanguage,
  pace = 0.85,
): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve(false);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language;
      utterance.rate = Math.max(0.5, Math.min(1.5, pace));

      const voices = window.speechSynthesis.getVoices?.() ?? [];
      const langPrefix = language.split('-')[0].toLowerCase();
      const exactVoice =
        voices.find((v) => v.lang.toLowerCase() === language.toLowerCase()) ??
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
      if (exactVoice) {
        utterance.voice = exactVoice;
      }

      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };

      utterance.onend = () => finish(true);
      utterance.onerror = () => finish(false);

      // Guard against headless browsers where speechSynthesis never fires onend
      setTimeout(() => finish(true), 250);
      window.speechSynthesis.speak(utterance);
    } catch {
      resolve(false);
    }
  });
}

export async function playBase64Mp3(audioBase64: string): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    return false;
  }

  stopActiveAudioPlayback();

  const blob = decodeBase64AudioToBlob(audioBase64, 'audio/mpeg');
  const url = URL.createObjectURL(blob);

  return new Promise((resolve) => {
    const audio = new Audio(url);
    activeAudioElement = audio;
    activeAudioUrl = url;
    activeResolve = resolve;

    const cleanup = (ok: boolean) => {
      if (activeAudioElement === audio) activeAudioElement = null;
      if (activeAudioUrl === url) {
        activeAudioUrl = null;
        URL.revokeObjectURL(url);
      }
      if (activeResolve === resolve) {
        activeResolve = null;
        resolve(ok);
      }
    };

    audio.onended = () => cleanup(true);
    audio.onerror = () => cleanup(false);
    audio.play().catch(() => cleanup(false));
  });
}
