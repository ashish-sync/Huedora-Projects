/**
 * Pure utilities for natural-sounding browser speechSynthesis playback:
 * 1) Sanitizes Markdown / URLs / code blocks while preserving natural sentence pauses.
 * 2) Ranks the browser/OS built-in voices, Indian and US English only: female first (en-IN
 *    preferred), then the system default English voice. Nothing to download or install.
 */

/** The only accents Zen offers: Indian English, then US English as the closest widely available match. */
export const ZEN_VOICE_LANGS = ['en-in', 'en-us'];

export const DEFAULT_SPEECH_RATE = 0.96;
export const DEFAULT_SPEECH_PITCH = 1.0;
export const ZEN_VOICE_TEST_ID = '__zen_voice_test__';
export const ZEN_VOICE_TEST_SAMPLE =
  'Hi, I am Zen, your TYLO ONE assistant. Natural voice playback is ready.';

const NOVELTY_OR_ROBOTIC_RE =
  /\b(espeak|compact|whisper|zarvox|trinoids|albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|fred|good news|hysterical|organ|jester|superstar|wobble)\b/i;

const NATURAL_VOICE_RE = /\b(natural|neural|online|enhanced|premium|studio|wavenet)\b/i;

/**
 * Built-in voices by gender, by name. Browsers don't report a voice's gender, so we
 * recognise the voices that ship with Windows, macOS/iOS, Chrome and Edge (no downloads).
 *  - Windows: Heera (en-IN), Zira, Hazel, Susan, Catherine, Linda; Ravi (en-IN), David, Mark, George
 *  - Edge online voices: Neerja (en-IN), Aria, Jenny, Sonia, Libby...; Prabhat (en-IN), Guy, Ryan...
 *  - macOS / iOS: Veena, Isha (en-IN), Samantha, Karen, Moira, Tessa, Serena...; Rishi (en-IN), Daniel, Alex...
 *  - Chrome: "Google UK English Female", "Google US English" (female); "Google UK English Male"
 */
const FEMALE_VOICE_RE =
  /\b(female|heera|neerja|veena|isha|sangeeta|lekha|aditi|raveena|kajal|ananya|kavya|meera|nisha|swati|zira|hazel|susan|catherine|linda|aria|jenny|sonia|libby|natasha|clara|emily|michelle|ana|samantha|karen|moira|tessa|fiona|serena|kate|allison|ava|victoria|zoe|nicky|kathy)\b/i;
const MALE_VOICE_RE =
  /\b(male|prabhat|rishi|ravi|ishan|david|mark|george|james|richard|sean|guy|ryan|william|thomas|christopher|eric|roger|brian|andrew|daniel|alex|tom|aaron|arthur|oliver|gordon|lee|rocko|reed|eddy|grandpa)\b/i;

/** 'female' | 'male' | 'unknown', from the voice's name (and Chrome's unlabelled US voice). */
export function voiceGender(voice) {
  const name = String(voice?.name || '');
  if (/\bfemale\b/i.test(name)) return 'female';
  if (/\bmale\b/i.test(name)) return 'male';
  // Chrome's "Google US English" has no gender in its name but is a female voice
  if (/^google\b/i.test(name) && /^en-us$/i.test(String(voice?.lang || '').replace(/_/g, '-'))) return 'female';
  if (FEMALE_VOICE_RE.test(name)) return 'female';
  if (MALE_VOICE_RE.test(name)) return 'male';
  return 'unknown';
}

/**
 * Browser-specific default Indian English (en-IN) female voice preference:
 * - Microsoft Edge: Microsoft Neerja Online (Natural) (en-IN)
 * - Safari (iPhone / Apple): Siri Female - English (India) (en-IN)
 * - Google Chrome: Google English (India) - Female (en-IN)
 */
export function detectPreferredBrowserEngine(
  userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '',
) {
  const ua = String(userAgent || '');
  if (/EdgA?\/|EdgiOS\//i.test(ua)) return 'edge';
  if (/CriOS\/|Chrome\//i.test(ua)) return 'chrome';
  if (/Safari\//i.test(ua) && !/Chrome|Chromium|Edg/i.test(ua)) return 'safari';
  return 'default';
}

function browserSpecificEnInFemaleBonus(name, browserEngine) {
  const clean = String(name || '');
  if (/\bmale\b/i.test(clean) && !/\bfemale\b/i.test(clean)) return 0;

  if (browserEngine === 'edge' && /neerja/i.test(clean)) {
    return /online.*natural|natural/i.test(clean) ? 350 : 280;
  }
  if (
    browserEngine === 'safari' &&
    (/siri.*female/i.test(clean) || /siri/i.test(clean) || /\b(veena|sangeeta|lekha)\b/i.test(clean))
  ) {
    return /siri.*female/i.test(clean) ? 350 : 280;
  }
  if (browserEngine === 'chrome' && /google/i.test(clean) && !/\bmale\b/i.test(clean)) {
    return /female|english.*india/i.test(clean) ? 350 : 280;
  }
  return 0;
}

function normalizeLangTag(lang = '') {
  return String(lang || '')
    .trim()
    .replace(/_/g, '-')
    .toLowerCase();
}

/**
 * Clean Markdown, URLs, and formatting symbols while preserving natural punctuation pauses.
 * @param {string} rawText
 * @returns {string}
 */
export function cleanTextForSpeech(rawText = '') {
  let text = String(rawText || '');
  if (!text.trim()) return '';

  // Remove fenced code blocks cleanly with a short pause boundary
  text = text.replace(/```[\s\S]*?```/g, '. Code snippet omitted. ');

  // Replace Markdown links [label](url) with just label
  text = text.replace(/!?\[([^\]]+)\]\((?:https?:\/\/|mailto:|\/)[^)]+\)/gi, '$1');

  // Remove bare URLs so TTS never reads "h t t p s colon slash slash..."
  text = text.replace(/\b(?:https?:\/\/|www\.)\S+/gi, '');

  // Strip Markdown headings and blockquotes while keeping sentence breaks
  text = text.replace(/^[ \t]*#{1,6}[ \t]+(.+)$/gm, (_m, line) => {
    const trimmed = line.trim();
    return /[.!?:;]$/.test(trimmed) ? trimmed : `${trimmed}.`;
  });
  text = text.replace(/^[ \t]*>[ \t]?/gm, '');

  // Convert list markers (•, -, *, 1.) into natural paused clauses
  text = text.replace(/^[ \t]*(?:[•\-*]|\d+[.)])[ \t]+(.+)$/gm, (_m, item) => {
    const trimmed = item.trim();
    if (!trimmed) return '';
    return /[.!?:;]$/.test(trimmed) ? trimmed : `${trimmed}.`;
  });

  // Unwrap emphasis (*, **, _, __, ~~) only where it wraps words, so snake_case ids
  // and arithmetic like "2 * 3 * 4" keep their characters
  text = text
    .replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, '$1')
    .replace(/(?<![\w])__(?=\S)(.+?)(?<=\S)__(?![\w])/g, '$1')
    .replace(/\*(?=\S)([^*]+?)(?<=\S)\*/g, '$1')
    .replace(/(?<![\w])_(?=\S)([^_]+?)(?<=\S)_(?![\w])/g, '$1')
    .replace(/~~(.*?)~~/g, '$1');
  // Inline code: speak its content; underscores in identifiers read as spaces
  text = text.replace(/`([^`]+)`/g, (_m, code) => code.replace(/_/g, ' '));

  // Remove horizontal rules or stray repeated punctuation artifacts
  text = text.replace(/^[ \t]*[-*_]{3,}[ \t]*$/gm, ' ');

  // Ensure line breaks without terminal punctuation produce a slight natural pause
  text = text.replace(/([^\s.!?:;,\n])\n+/g, '$1. ');
  text = text.replace(/\n+/g, ' ');

  // Collapse redundant spaces and stray double punctuation
  text = text
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/([.!?;:])\s*\1+/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  return text;
}

/**
 * Longest piece spoken as one utterance. Chrome silently stops network voices after
 * roughly 15 seconds of continuous speech, so longer replies are spoken in chunks.
 */
export const SPEECH_CHUNK_MAX_CHARS = 180;

function splitLongPiece(piece, maxLen) {
  if (piece.length <= maxLen) return [piece];
  // Prefer clause boundaries, then fall back to word boundaries
  const clauses = piece.split(/(?<=[,;:])\s+/);
  const out = [];
  let current = '';
  const pushWords = (text) => {
    for (const word of text.split(/\s+/)) {
      if (!word) continue;
      if (current && `${current} ${word}`.length > maxLen) {
        out.push(current);
        current = word;
      } else {
        current = current ? `${current} ${word}` : word;
      }
    }
  };
  for (const clause of clauses) {
    const candidate = current ? `${current} ${clause}` : clause;
    if (candidate.length <= maxLen) {
      current = candidate;
    } else if (clause.length <= maxLen) {
      out.push(current);
      current = clause;
    } else {
      pushWords(clause);
    }
  }
  if (current) out.push(current);
  return out;
}

/**
 * Split cleaned speech text into sentence-sized chunks of at most `maxLen` characters,
 * merging short sentences so playback doesn't pause after every few words.
 * @param {string} text
 * @param {number} [maxLen]
 * @returns {string[]}
 */
export function splitTextForSpeech(text = '', maxLen = SPEECH_CHUNK_MAX_CHARS) {
  const clean = String(text || '').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];
  const sentences = clean.split(/(?<=[.!?])\s+/).flatMap((s) => splitLongPiece(s.trim(), maxLen));
  const chunks = [];
  for (const sentence of sentences) {
    if (!sentence) continue;
    const last = chunks[chunks.length - 1];
    if (last && `${last} ${sentence}`.length <= maxLen) {
      chunks[chunks.length - 1] = `${last} ${sentence}`;
    } else {
      chunks.push(sentence);
    }
  }
  return chunks;
}

/**
 * Score a built-in voice. Order of preference:
 *   1. female voices, Indian English (en-IN) first, then US English (en-US)
 *   2. voices of unknown gender, same language order
 *   3. male voices
 * Within a group: natural/online voices and the browser's own voices first.
 * @param {SpeechSynthesisVoice} voice
 * @param {string} [userAgent]
 * @returns {number}
 */
export function scoreSpeechVoice(voice, userAgent) {
  if (!voice) return -10000;
  const lang = normalizeLangTag(voice.lang);
  const name = String(voice.name || '');
  const gender = voiceGender(voice);
  let score = 0;

  if (gender === 'female') score += 2000;
  else if (gender === 'unknown') score += 1000;

  if (lang === 'en-in') score += 600;
  else if (lang === 'en-us') score += 300;
  else if (lang.startsWith('en-')) score += 250;
  else if (lang === 'en') score += 240;
  else score -= 5000;

  if (NATURAL_VOICE_RE.test(name)) score += 200;
  if (gender === 'female' && lang === 'en-in') {
    // The browser's own voice (Edge: Neerja, Chrome: Google, Safari: Siri) is the one sure to work there
    score += browserSpecificEnInFemaleBonus(name, detectPreferredBrowserEngine(userAgent));
  }
  if (NOVELTY_OR_ROBOTIC_RE.test(name)) score -= 3000;
  if (voice.localService) score += 15;
  if (voice.default && lang.startsWith('en')) score += 10;

  return score;
}

/**
 * Deduplicate and sort available voices by quality & English (India) preference.
 * English voices come first, keeping any non-English fallback only if needed.
 * @param {SpeechSynthesisVoice[]} voices
 * @param {string} [userAgent]
 * @returns {SpeechSynthesisVoice[]}
 */
export function sortSpeechVoices(voices = [], userAgent) {
  const list = Array.isArray(voices) ? voices : [];
  const seen = new Set();
  const unique = [];

  for (const voice of list) {
    if (!voice || !voice.name) continue;
    const key = String(voice.voiceURI || `${voice.name}|${voice.lang || ''}`);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(voice);
  }

  // Zen offers Indian and US English only (other accents sound heavy to Indian listeners).
  // Other English voices are kept only as a last resort when a device has neither.
  const indianOrUs = unique.filter((v) => ZEN_VOICE_LANGS.includes(normalizeLangTag(v.lang)));
  const englishVoices = unique.filter((v) => /^en(-|$)/.test(normalizeLangTag(v.lang)));
  const pool = indianOrUs.length ? indianOrUs : englishVoices.length ? englishVoices : unique;
  return [...pool].sort((a, b) => {
    const diff = scoreSpeechVoice(b, userAgent) - scoreSpeechVoice(a, userAgent);
    if (diff !== 0) return diff;
    return String(a.name || '').localeCompare(String(b.name || ''));
  });
}

/**
 * Resolve either the user-selected voice (if present in current voice list)
 * or the highest-ranked natural en-IN female / English voice.
 * @param {SpeechSynthesisVoice[]} voices
 * @param {string} [preferredVoiceURI]
 * @param {string} [userAgent]
 * @returns {SpeechSynthesisVoice | null}
 */
export function pickBestSpeechVoice(voices = [], preferredVoiceURI = '', userAgent) {
  const sorted = sortSpeechVoices(voices, userAgent);
  if (!sorted.length) return null;
  if (preferredVoiceURI) {
    const matched = sorted.find((v) => String(v.voiceURI || v.name) === String(preferredVoiceURI));
    if (matched) return matched;
  }
  const isEnglish = (v) => /^en(-|$)/.test(normalizeLangTag(v.lang));
  const top = sorted[0];
  // No English voice at all: let the browser use its default voice with lang en-IN
  if (!isEnglish(top)) return null;
  if (voiceGender(top) === 'female' && !NOVELTY_OR_ROBOTIC_RE.test(top.name)) return top;
  // No female voice: fall back to the system's default English voice (if it's on the list)
  const systemDefault = sorted.find((v) => v.default && isEnglish(v));
  return systemDefault || top;
}
