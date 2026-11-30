import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';

if (typeof window !== 'undefined') {
  if (!('speechSynthesis' in window)) {
    Object.defineProperty(window, 'speechSynthesis', {
      writable: true,
      value: {
        cancel: () => {},
        speak: () => {},
        getVoices: () => [],
      },
    });
  }
  if (typeof globalThis.SpeechSynthesisUtterance === 'undefined') {
    globalThis.SpeechSynthesisUtterance = class {
      text: string;
      lang = 'en-IN';
      rate = 1;
      voice: unknown = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text = '') {
        this.text = text;
      }
    } as unknown as typeof SpeechSynthesisUtterance;
  }
}
