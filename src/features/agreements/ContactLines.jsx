import { Mail, Phone } from 'lucide-react';
import { cleanPhone } from '../../shared/validation.js';

function Line({ icon, value, label, onOpen, sub }) {
  const className = `contact-line${sub ? ' contact-line--sub' : ''}`;
  const content = <>{icon}<span className="contact-line__text">{value}</span></>;
  if (!onOpen) return <span className={className} title={value}>{content}</span>;
  return (
    <button
      type="button"
      className={className}
      title={label}
      aria-label={`${label}: ${value}`}
      onClick={(e) => {
        e.stopPropagation(); // the row itself opens the contact
        onOpen();
      }}
    >
      {content}
    </button>
  );
}

/** Number and email in two short lines. Clicking one starts a WhatsApp message or an email. */
export default function ContactLines({ contact, onWhatsApp, onEmail }) {
  const phone = cleanPhone(contact.contact || contact.mobile || '');
  const email = contact.email || '';
  const canWhatsApp = Boolean(onWhatsApp) && /^[6-9]\d{9}$/.test(phone);
  if (!phone && !email) return '-';
  return (
    <div className="contact-lines">
      {phone ? (
        <Line
          icon={canWhatsApp ? <img src="/brand/whatsapp.svg" width="14" height="14" alt="" /> : <Phone size={14} aria-hidden="true" />}
          value={phone}
          label={`WhatsApp ${contact.name || phone}`}
          onOpen={canWhatsApp ? () => onWhatsApp(contact, phone) : undefined}
        />
      ) : null}
      {phone && contact.greetingsPaused === 'unreachable' ? (
        <span className="contact-line contact-line--check" title="The birthday card could not reach this number on WhatsApp">Please check number</span>
      ) : null}
      {email ? (
        <Line
          sub={Boolean(phone)}
          icon={<Mail size={14} aria-hidden="true" />}
          value={email}
          label={`Email ${contact.name || email}`}
          onOpen={onEmail ? () => onEmail(contact) : undefined}
        />
      ) : null}
    </div>
  );
}
