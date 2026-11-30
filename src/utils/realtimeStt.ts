import type { SupportedLanguage } from '../../shared/types.ts';
import { pcm16ArrayBufferToBase64 } from './pcm16Resampler.ts';

export type SarvamRealtimeEvent =
  | { event: 'session.begin'; request_id: string; config?: Record<string, unknown> }
  | { event: 'vad.speech_start'; utterance_idx: number; confidence?: string }
  | { event: 'vad.speech_end'; utterance_idx: number; confidence?: string }
  | { event: 'transcript.partial'; utterance_idx: number; text: string; language?: string }
  | {
      event: 'transcript.final';
      utterance_idx: number;
      text: string;
      language?: string;
      language_confidence?: number | string;
    }
  | { event: 'pong' }
  | { event: 'session.end'; request_id: string }
  | {
      event: 'error';
      code: string;
      is_fatal: boolean;
      message: string;
      status_code?: number;
    };

export interface RealtimeSttCallbacks {
  onSessionBegin?: (requestId: string) => void;
  onVadSpeechStart?: () => void;
  onVadSpeechEnd?: () => void;
  onPartialTranscript?: (text: string, detectedLanguage?: string) => void;
  onFinalTranscript?: (text: string, detectedLanguage?: string, languageConfidence?: number) => void;
  onError?: (err: { code: string; message: string; isFatal: boolean; statusCode?: number }) => void;
  onClose?: (code: number, reason: string) => void;
}

export function buildWorkerSttWebSocketUrl(params: {
  language: SupportedLanguage | 'auto';
  keyterms: string[];
}): string {
  const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/$/, '');
  const baseOrigin = apiBase
    ? apiBase.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://')
    : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`;

  const url = new URL(`${baseOrigin}/api/sarvam/stt`);
  url.searchParams.set('language_code', params.language);
  if (params.keyterms.length > 0) {
    url.searchParams.set('keyterms', JSON.stringify(params.keyterms.slice(0, 50)));
  }
  return url.toString();
}

export class RealtimeSttSession {
  private ws: WebSocket | null = null;
  private audioCtx: AudioContext | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private micStream: MediaStream | null = null;
  private keepaliveTimer: number | null = null;
  private callbacks: RealtimeSttCallbacks;
  private closed = false;

  constructor(callbacks: RealtimeSttCallbacks) {
    this.callbacks = callbacks;
  }

  async start(params: {
    language: SupportedLanguage | 'auto';
    keyterms: string[];
    onLocalSpeechEnergy?: (rms: number) => void;
  }): Promise<void> {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      throw new Error('Microphone API unavailable');
    }

    // 1. Capture microphone with echo cancellation & noise suppression for turn-taking/barge-in
    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
      video: false,
    });

    // 2. Open bidirectional WebSocket to Cloudflare Worker proxy (/api/sarvam/stt)
    const wsUrl = buildWorkerSttWebSocketUrl({
      language: params.language,
      keyterms: params.keyterms,
    });

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          reject(new Error('WebSocket connection failed'));
        } else {
          this.callbacks.onError?.({
            code: 'WS_ERROR',
            message: 'Realtime voice connection interrupted.',
            isFatal: true,
          });
        }
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as SarvamRealtimeEvent;
          switch (msg.event) {
            case 'session.begin':
              this.callbacks.onSessionBegin?.(msg.request_id);
              break;
            case 'vad.speech_start':
              this.callbacks.onVadSpeechStart?.();
              break;
            case 'vad.speech_end':
              this.callbacks.onVadSpeechEnd?.();
              break;
            case 'transcript.partial':
              this.callbacks.onPartialTranscript?.(msg.text, msg.language);
              break;
            case 'transcript.final':
              this.callbacks.onFinalTranscript?.(
                msg.text,
                msg.language,
                msg.language_confidence === undefined ? undefined : Number(msg.language_confidence),
              );
              break;
            case 'error':
              this.callbacks.onError?.({
                code: msg.code,
                message: msg.message,
                isFatal: msg.is_fatal,
                statusCode: msg.status_code,
              });
              break;
            default:
              break;
          }
        } catch {
          // Ignore non-JSON frames
        }
      };

      ws.onclose = (ev) => {
        if (!settled) {
          settled = true;
          reject(new Error(ev.reason || `WebSocket closed (${ev.code})`));
        } else if (!this.closed) {
          this.callbacks.onClose?.(ev.code, ev.reason);
        }
      };
    });

    // 3. Connect AudioWorklet to stream ~100 ms 16 kHz mono PCM16 frames
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioCtx = new AudioCtx();
    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume();
    }

    await this.audioCtx.audioWorklet.addModule('/pcm16-worklet.js');
    this.sourceNode = this.audioCtx.createMediaStreamSource(this.micStream);
    this.workletNode = new AudioWorkletNode(this.audioCtx, 'pcm16-resampler-processor');

    this.workletNode.port.onmessage = (event: MessageEvent<{ type: string; buffer: ArrayBuffer; rms: number }>) => {
      if (this.closed || !event.data || event.data.type !== 'pcm16') return;
      params.onLocalSpeechEnergy?.(event.data.rms);
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        const audio = pcm16ArrayBufferToBase64(event.data.buffer);
        this.ws.send(JSON.stringify({ event: 'audio_input', audio }));
      }
    };

    // Connect through a muted GainNode (0 gain) so AudioWorklet processes without audio feedback
    const silentGain = this.audioCtx.createGain();
    silentGain.gain.value = 0;
    this.sourceNode.connect(this.workletNode);
    this.workletNode.connect(silentGain);
    silentGain.connect(this.audioCtx.destination);

    this.keepaliveTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ event: 'ping' }));
      }
    }, 20000);
  }

  endTurn(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ event: 'end' }));
    }
  }

  async stop(): Promise<void> {
    if (this.closed) return;
    this.closed = true;

    if (this.keepaliveTimer !== null) {
      window.clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }

    try {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ event: 'end' }));
        this.ws.close(1000, 'Session ended');
      }
    } catch {
      // ignore
    }
    this.ws = null;

    try {
      this.workletNode?.disconnect();
      this.sourceNode?.disconnect();
      await this.audioCtx?.close();
    } catch {
      // ignore
    }
    this.workletNode = null;
    this.sourceNode = null;
    this.audioCtx = null;

    this.micStream?.getTracks().forEach((tr) => tr.stop());
    this.micStream = null;
  }
}
