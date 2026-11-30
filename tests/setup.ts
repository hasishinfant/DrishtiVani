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

// Newer Node versions expose an empty global localStorage that shadows jsdom's; provide an in-memory one
if (typeof window !== 'undefined' && !window.localStorage) {
  const store = new Map<string, string>();
  const memoryStorage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(window, 'localStorage', { configurable: true, value: memoryStorage });
  Object.defineProperty(window, 'sessionStorage', { configurable: true, value: { ...memoryStorage } });
}

// Start component tests on the main elder screen (the first-visit intro is tested explicitly)
if (typeof window !== 'undefined') {
  beforeEach(() => {
    try {
      window.localStorage.setItem('drishtivani.introSeen', '1');
    } catch {
      // ignore
    }
  });
}
