import { ExternalLink, Reply } from 'lucide-react';
import WhatsAppText from './WhatsAppText.jsx';

/** A template as it looks on the person's phone. */
export default function MessagePreview({ header, body, footer, buttons = [], label = 'Message preview' }) {
  return (
    <figure className="wa-phone" aria-label={label}>
      <div className="wa-phone__bubble">
        {header && <strong className="wa-phone__header">{header}</strong>}
        <p><WhatsAppText>{body}</WhatsAppText></p>
        {footer && <small>{footer}</small>}
      </div>
      {buttons.map((b) => (
        <span key={b.text} className="wa-phone__button">
          {b.type === 'URL' ? <ExternalLink size={14} aria-hidden="true" /> : <Reply size={14} aria-hidden="true" />}
          {b.text}
        </span>
      ))}
    </figure>
  );
}
