/**
 * AudioWorkletProcessor that resamples microphone audio to 16 kHz mono PCM16
 * and emits ~100 ms chunks (1,600 samples = 3,200 bytes) to the main thread.
 */
class Pcm16ResamplerProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetSampleRate = 16000;
    this.chunkSamples = 1600; // 100 ms at 16 kHz
    this.buffer = new Int16Array(this.chunkSamples);
    this.offset = 0;
    this.phase = 0;
    this.lastSample = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0 || !input[0]) {
      return true;
    }

    // Downmix to mono if multiple channels are present
    const ch0 = input[0];
    const ch1 = input.length > 1 ? input[1] : null;
    const len = ch0.length;
    const mono = new Float32Array(len);
    if (ch1) {
      for (let i = 0; i < len; i++) {
        mono[i] = 0.5 * (ch0[i] + ch1[i]);
      }
    } else {
      mono.set(ch0);
    }

    const ratio = sampleRate / this.targetSampleRate;

    while (this.phase < len) {
      const idx = Math.floor(this.phase);
      const frac = this.phase - idx;
      const s0 = idx === 0 && this.phase < 1 ? this.lastSample : mono[idx];
      const s1 = idx + 1 < len ? mono[idx + 1] : mono[len - 1];
      const sample = idx === 0 && this.phase < 1 ? mono[0] : s0 + (s1 - s0) * frac;

      const clamped = Math.max(-1, Math.min(1, sample));
      this.buffer[this.offset++] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;

      if (this.offset >= this.chunkSamples) {
        let sumSq = 0;
        for (let j = 0; j < this.chunkSamples; j++) {
          const norm = this.buffer[j] / 0x8000;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / this.chunkSamples);
        const out = this.buffer.slice(0);
        this.port.postMessage({ type: 'pcm16', buffer: out.buffer, rms }, [out.buffer]);
        this.offset = 0;
      }

      this.phase += ratio;
    }

    this.lastSample = mono[len - 1];
    this.phase -= len;
    return true;
  }
}

registerProcessor('pcm16-resampler-processor', Pcm16ResamplerProcessor);
