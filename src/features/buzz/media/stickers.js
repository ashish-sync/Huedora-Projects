/**
 * Buzz Box sticker library. Artwork: public/stickers/buzz/<id>.svg (original TYLO set).
 * Posts store only the id, so never rename or delete an id or file that has shipped.
 * To add one: drop the SVG in that folder and list it in a category below.
 */
export const STICKER_CATEGORIES = Object.freeze([
  {
    id: 'celebrate',
    label: 'Celebrate',
    stickers: [
      { id: 'well-done', label: 'Well done!' },
      { id: 'congrats', label: 'Congrats!' },
      { id: 'party', label: 'Party time!' },
      { id: 'birthday', label: 'Happy birthday!' },
      { id: 'high-five', label: 'High five!' },
      { id: 'star-performer', label: 'Star performer' },
    ],
  },
  {
    id: 'thanks',
    label: 'Thanks',
    stickers: [
      { id: 'thank-you', label: 'Thank you!' },
      { id: 'shukriya', label: 'Shukriya' },
      { id: 'big-help', label: 'Big help!' },
      { id: 'you-rock', label: 'You rock!' },
      { id: 'big-heart', label: 'Much love' },
      { id: 'kudos', label: 'Kudos!' },
    ],
  },
  {
    id: 'teamwork',
    label: 'Teamwork',
    stickers: [
      { id: 'on-it', label: 'On it!' },
      { id: 'done', label: 'Done!' },
      { id: 'idea', label: 'Great idea!' },
      { id: 'teamwork', label: 'Teamwork!' },
      { id: 'on-target', label: 'On target!' },
      { id: 'lets-go', label: 'Let’s go!' },
    ],
  },
  {
    id: 'mood',
    label: 'Mood',
    stickers: [
      { id: 'happy', label: 'Good vibes' },
      { id: 'laughing', label: 'Ha ha ha!' },
      { id: 'cool', label: 'Too cool' },
      { id: 'wow', label: 'Wow!' },
      { id: 'chai-time', label: 'Chai time' },
      { id: 'sleepy', label: 'Need coffee' },
    ],
  },
]);

const BY_ID = new Map(
  STICKER_CATEGORIES.flatMap((category) => category.stickers).map((sticker) => [sticker.id, sticker]),
);

export function findSticker(id) {
  return BY_ID.get(String(id || '')) || null;
}

export function stickerUrl(id) {
  return `${import.meta.env.BASE_URL || '/'}stickers/buzz/${id}.svg`;
}
