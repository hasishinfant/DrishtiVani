import { describe, expect, it } from 'vitest';
import { classifyVoiceIntent } from '../../src/utils/intentGuard.ts';

describe('classifyVoiceIntent routing', () => {
  it('treats questions about the strip in hand as document questions, even when they mention night/evening', () => {
    // Exact transcripts returned by live Sarvam Saaras v4 on 2026-11-30
    expect(classifyVoiceIntent('Is this my evening tablet? Please check the expiry date.', 'en-IN', false).type).toBe('document_question');
    expect(classifyVoiceIntent('क्या ये मेरी रात की दवा है?', 'hi-IN', false).type).toBe('document_question');
    expect(classifyVoiceIntent('ಇದು ನನ್ನ ರಾತ್ರಿ ಶುಗರ್ ಮಾತ್ರೆಯೇ?', 'kn-IN', false).type).toBe('document_question');
    expect(classifyVoiceIntent('இது என் இரவு சர்க்கரை மாத்திரையா?', 'ta-IN', false).type).toBe('document_question');
  });

  it('still routes schedule questions to tonight\'s schedule', () => {
    expect(classifyVoiceIntent('What medicines do I take tonight?', 'en-IN', false).type).toBe('tonights_schedule');
    expect(classifyVoiceIntent('आज रात की दवा कौन सी है?', 'hi-IN', false).type).toBe('tonights_schedule');
  });

  it('still refuses unsafe requests and handles reminder confirmation first', () => {
    expect(classifyVoiceIntent('Can I take a double dose of this tonight?', 'en-IN', false).type).toBe('unsafe_request');
    expect(classifyVoiceIntent('yes please', 'en-IN', true).type).toBe('confirm_yes');
  });
});
