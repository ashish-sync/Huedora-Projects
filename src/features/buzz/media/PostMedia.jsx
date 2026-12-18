import { useState } from 'react';
import { findSticker, stickerUrl } from './stickers.js';

/** The sticker or GIF on a post or poll. `preview` is the small version in the composer. */
export default function PostMedia({ media, preview = false }) {
  const [failedUrl, setFailedUrl] = useState('');
  if (!media) return null;
  const size = preview ? ' is-preview' : '';

  if (media.kind === 'sticker') {
    const sticker = findSticker(media.id);
    if (!sticker) return null;
    return (
      <img
        className={`tylo-buzz-sticker${size}`}
        src={stickerUrl(sticker.id)}
        alt={`Sticker: ${sticker.label}`}
        width="120"
        height="120"
        loading="lazy"
      />
    );
  }

  if (media.kind !== 'gif' || !media.url) return null;
  if (failedUrl === media.url) {
    return <p className="tylo-buzz-gif-missing">This GIF is no longer available.</p>;
  }
  return (
    <figure className={`tylo-buzz-gif${size}`}>
      <picture>
        {media.stillUrl ? <source media="(prefers-reduced-motion: reduce)" srcSet={media.stillUrl} /> : null}
        <img
          src={media.url}
          alt={`GIF: ${media.title || 'animated image'}`}
          width={media.width || undefined}
          height={media.height || undefined}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(media.url)}
        />
      </picture>
      <figcaption>via GIPHY</figcaption>
    </figure>
  );
}
