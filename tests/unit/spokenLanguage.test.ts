import { describe, expect, it } from 'vitest';
import { classifyVoiceIntent, detectSpokenLanguage, extractRequestedSlot } from '../../src/utils/intentGuard.ts';

describe('detectSpokenLanguage (answer in the language the user spoke)', () => {
  it('uses native script first', () => {
    expect(detectSpokenLanguage('ಇದು ನನ್ನ ರಾತ್ರಿ ಮಾತ್ರೆಯೇ?')).toBe('kn-IN');
    expect(detectSpokenLanguage('இது என் இரவு மாத்திரையா?', 'ta-IN', 1)).toBe('ta-IN');
    expect(detectSpokenLanguage('क्या ये मेरी रात की दवा है?')).toBe('hi-IN');
  });

  it('corrects Sarvam auto-detect when it labels romanised Hindi/Kannada as English (live transcripts, 2026-11-30)', () => {
    expect(detectSpokenLanguage('Kya yeh meri raat ki dawa hai?', 'en-IN')).toBe('hi-IN');
    expect(detectSpokenLanguage('Idu nanna raatri maatre.', 'en-IN')).toBe('kn-IN');
  });

  it('trusts English only when Sarvam is confident and no Indian-language words appear', () => {
    expect(detectSpokenLanguage('Is this my evening tablet? Please check the expiry date.', 'en-IN', 1)).toBe('en-IN');
    expect(detectSpokenLanguage('Is this my evening tablet?', 'en-IN')).toBeNull();
  });

  it('returns null when unsure, so the chosen language is kept', () => {
    expect(detectSpokenLanguage('Glycomet', undefined)).toBeNull();
    expect(detectSpokenLanguage('')).toBeNull();
  });

  it('routes romanised questions about the strip in hand and their time words correctly', () => {
    expect(classifyVoiceIntent('Idu nanna raatri maatre.', 'kn-IN', false).type).toBe('document_question');
    expect(extractRequestedSlot('Idu nanna raatri maatre.')).toBe('night');
    expect(extractRequestedSlot('Idhu en iravu maathirai-a?')).toBe('night');
    expect(extractRequestedSlot('Idu nanna beligge maatre?')).toBe('morning');
  });
});
