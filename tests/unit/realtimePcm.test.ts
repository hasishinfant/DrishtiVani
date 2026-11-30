import { describe, expect, it } from 'vitest';
import {
  CHUNK_SAMPLES_100MS,
  pcm16ArrayBufferToBase64,
  resampleFloat32ToPcm16,
} from '../../src/utils/pcm16Resampler.ts';

describe('PCM16 16 kHz Mono Resampler', () => {
  it('resamples 100 ms of 48 kHz mono audio into 1,600 PCM16 samples (3,200 bytes)', () => {
    const input48k = new Float32Array(4800);
    for (let i = 0; i < input48k.length; i++) {
      input48k[i] = Math.sin((2 * Math.PI * 440 * i) / 48000) * 0.5;
    }

    const pcm16 = resampleFloat32ToPcm16(input48k, 48000, 16000);
    expect(pcm16.length).toBe(CHUNK_SAMPLES_100MS);
    expect(pcm16.byteLength).toBe(3200);

    const b64 = pcm16ArrayBufferToBase64(pcm16.buffer as ArrayBuffer);
    expect(b64.length).toBeGreaterThan(100);
    expect(atob(b64).length).toBe(3200);
  });

  it('clamps out-of-range float samples safely to Int16 bounds', () => {
    const input = new Float32Array([-2.5, 2.5, 0]);
    const pcm16 = resampleFloat32ToPcm16(input, 16000, 16000);
    expect(pcm16[0]).toBe(-32768);
    expect(pcm16[1]).toBe(32767);
    expect(pcm16[2]).toBe(0);
  });
});
