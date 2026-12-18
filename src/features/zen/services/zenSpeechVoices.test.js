import { describe, expect, it } from 'vitest';
import { pickBestSpeechVoice, sortSpeechVoices, voiceGender } from './zenSpeechUtils.js';

const v = (name, lang, extra = {}) => ({ name, lang, voiceURI: name, localService: true, ...extra });

const CHROME_WIN_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const EDGE_WIN_UA = `${CHROME_WIN_UA} Edg/131.0.0.0`;
const SAFARI_MAC_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
const CHROME_MAC_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Voices as these platforms actually list them (built in; nothing to install)
const WINDOWS_SYSTEM = [
  v('Microsoft David - English (United States)', 'en-US', { default: true }),
  v('Microsoft Mark - English (United States)', 'en-US'),
  v('Microsoft Zira - English (United States)', 'en-US'),
];
const WINDOWS_INDIA = [
  v('Microsoft Heera - English (India)', 'en-IN'),
  v('Microsoft Ravi - English (India)', 'en-IN'),
];
const CHROME_CLOUD = [
  v('Google US English', 'en-US', { localService: false }),
  v('Google UK English Female', 'en-GB', { localService: false }),
  v('Google UK English Male', 'en-GB', { localService: false }),
  v('Google हिन्दी', 'hi-IN', { localService: false }),
];
const MAC_SYSTEM = [
  v('Samantha', 'en-US', { default: true }),
  v('Daniel', 'en-GB'),
  v('Karen', 'en-AU'),
  v('Rishi', 'en-IN'),
  v('Albert', 'en-US'),
];

describe('Zen read-aloud voice choice', () => {
  it('recognises built-in voice genders by name', () => {
    expect(voiceGender(v('Microsoft Heera - English (India)', 'en-IN'))).toBe('female');
    expect(voiceGender(v('Microsoft Ravi - English (India)', 'en-IN'))).toBe('male');
    expect(voiceGender(v('Google US English', 'en-US'))).toBe('female');
    expect(voiceGender(v('Google UK English Male', 'en-GB'))).toBe('male');
    expect(voiceGender(v('Veena', 'en-IN'))).toBe('female');
    expect(voiceGender(v('English India', 'en-IN'))).toBe('unknown');
  });

  it('Windows + Chrome: picks the built-in Indian English female voice (Heera)', () => {
    const voices = [...WINDOWS_SYSTEM, ...WINDOWS_INDIA, ...CHROME_CLOUD];
    expect(pickBestSpeechVoice(voices, '', CHROME_WIN_UA)?.name).toBe('Microsoft Heera - English (India)');
  });

  it('Windows without the India voices: picks a female US voice, never a British one', () => {
    const voices = [...WINDOWS_SYSTEM, ...CHROME_CLOUD];
    const chosen = pickBestSpeechVoice(voices, '', CHROME_WIN_UA);
    expect(voiceGender(chosen)).toBe('female');
    expect(chosen?.lang).toBe('en-US');
    // Firefox/other browsers on Windows only see the system voices: Zira
    expect(pickBestSpeechVoice(WINDOWS_SYSTEM)?.name).toBe('Microsoft Zira - English (United States)');
  });

  it('Edge: prefers its built-in online Indian English female voice (Neerja)', () => {
    const voices = [
      ...WINDOWS_SYSTEM,
      ...WINDOWS_INDIA,
      v('Microsoft Neerja Online (Natural) - English (India)', 'en-IN', { localService: false }),
      v('Microsoft Prabhat Online (Natural) - English (India)', 'en-IN', { localService: false }),
    ];
    expect(pickBestSpeechVoice(voices, '', EDGE_WIN_UA)?.name).toMatch(/Neerja/);
  });

  it('macOS: Veena when present, otherwise a female English voice, never a novelty voice', () => {
    expect(pickBestSpeechVoice([...MAC_SYSTEM, v('Veena', 'en-IN')], '', SAFARI_MAC_UA)?.name).toBe('Veena');
    expect(pickBestSpeechVoice(MAC_SYSTEM, '', SAFARI_MAC_UA)?.name).toBe('Samantha');
    expect(pickBestSpeechVoice([...MAC_SYSTEM, ...CHROME_CLOUD], '', CHROME_MAC_UA)?.name).not.toBe('Albert');
  });

  it('no female English voice: falls back to the system default English voice', () => {
    const voices = [v('Microsoft Ravi - English (India)', 'en-IN'), v('Microsoft David', 'en-US', { default: true })];
    expect(pickBestSpeechVoice(voices)?.name).toBe('Microsoft David');
  });

  it('no English voice at all: lets the browser use its default (returns null)', () => {
    expect(pickBestSpeechVoice([v('Google हिन्दी', 'hi-IN'), v('Anna', 'de-DE')])).toBeNull();
    expect(pickBestSpeechVoice([])).toBeNull();
  });

  it('a voice the user picked always wins', () => {
    const voices = [...WINDOWS_SYSTEM, ...WINDOWS_INDIA];
    expect(pickBestSpeechVoice(voices, 'Microsoft Mark - English (United States)')?.name).toBe(
      'Microsoft Mark - English (United States)',
    );
  });

  it('offers Indian and US English only; British and Australian voices are left out', () => {
    const mixed = [
      v('Google UK English Female', 'en-GB'),
      v('Google UK English Male', 'en-GB'),
      v('Karen', 'en-AU'),
      v('Microsoft David', 'en-US', { default: true }),
      v('Microsoft Zira', 'en-US'),
      v('Microsoft Heera', 'en-IN'),
    ];
    expect(sortSpeechVoices(mixed).map((x2) => x2.lang).sort()).toEqual(['en-IN', 'en-US', 'en-US']);
    expect(pickBestSpeechVoice(mixed)?.name).toBe('Microsoft Heera');
    // A previously saved British voice is no longer offered, so the automatic choice applies
    expect(pickBestSpeechVoice(mixed, 'Google UK English Female')?.name).toBe('Microsoft Heera');
    // Only British/Australian voices on the device: use them rather than go silent
    expect(pickBestSpeechVoice([v('Microsoft Hazel', 'en-GB'), v('Karen', 'en-AU')])?.name).toBeTruthy();
  });
});
