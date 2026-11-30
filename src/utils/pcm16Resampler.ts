export const TARGET_STT_SAMPLE_RATE = 16000;
export const CHUNK_SAMPLES_100MS = 1600; // 100 ms * 16,000 Hz = 1,600 samples = 3,200 bytes

/**
 * Pure TypeScript 16 kHz mono PCM16 resampler (mirrors public/pcm16-worklet.js for unit testing & fallback).
 */
export function resampleFloat32ToPcm16(
  input: Float32Array,
  sourceSampleRate: number,
  targetSampleRate = TARGET_STT_SAMPLE_RATE,
): Int16Array {
  if (input.length === 0 || sourceSampleRate <= 0) {
    return new Int16Array(0);
  }

  if (sourceSampleRate === targetSampleRate) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }

  const ratio = sourceSampleRate / targetSampleRate;
  const outputLength = Math.floor(input.length / ratio);
  const out = new Int16Array(outputLength);

  for (let i = 0; i < outputLength; i++) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = input[idx];
    const s1 = idx + 1 < input.length ? input[idx + 1] : input[input.length - 1];
    const sample = Math.max(-1, Math.min(1, s0 + (s1 - s0) * frac));
    out[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }

  return out;
}

export function pcm16ArrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}
