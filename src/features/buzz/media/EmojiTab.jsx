import EmojiPicker from 'emoji-picker-react';

const APP_COLOURS = {
  '--epr-bg-color': 'var(--bg-tier-2)',
  '--epr-category-label-bg-color': 'var(--bg-tier-2)',
  borderWidth: 0,
  borderRadius: 0,
};

/** Loaded on demand (its own chunk). Native emoji only: plain Unicode text, no image downloads. */
export default function EmojiTab({ onSelect }) {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  return (
    <EmojiPicker
      onEmojiClick={(data) => onSelect(data.emoji)}
      emojiStyle="native"
      theme={dark ? 'dark' : 'light'}
      /* Newer emoji show as empty boxes on Windows 10 and older phones */
      emojiVersion="12.0"
      autoFocusSearch={false}
      previewConfig={{ showPreview: false }}
      searchPlaceholder="Search emoji"
      style={APP_COLOURS}
      width="100%"
      height="100%"
    />
  );
}
