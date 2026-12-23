import { Fragment } from 'react';

const TOKEN = /(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|https?:\/\/[^\s<>"]+)/g;
const TAGS = { '*': 'strong', _: 'em', '~': 's' };

/** Shows *bold*, _italic_, ~strikethrough~ and links the way WhatsApp does. */
export default function WhatsAppText({ children }) {
  const parts = String(children || '').split(TOKEN);
  return parts.map((part, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
    if (/^https?:/.test(part)) {
      const url = part.replace(/[.,!?)]+$/, '');
      return <Fragment key={i}><a href={url} target="_blank" rel="noopener noreferrer">{url}</a>{part.slice(url.length)}</Fragment>;
    }
    // Like WhatsApp: only when the marks sit against the words, and not inside one ("camp_day_plan").
    const inside = part.slice(1, -1);
    const joined = /[\p{L}\p{N}]$/u.test(parts[i - 1] || '') || /^[\p{L}\p{N}]/u.test(parts[i + 1] || '');
    if (joined || inside !== inside.trim()) return <Fragment key={i}>{part}</Fragment>;
    const Tag = TAGS[part[0]];
    return <Tag key={i}>{inside}</Tag>;
  });
}
