/** The two ways a document reaches the receiver. A way without an address or number cannot be ticked. */
export default function DeliveryOptions({ email, mobile, value, onChange }) {
  const option = (key, label, address, missing) => (
    <label className="check-row">
      <input
        type="checkbox"
        checked={Boolean(address) && value[key]}
        disabled={!address}
        onChange={(e) => onChange({ ...value, [key]: e.target.checked })}
      />
      <span>
        {label} <span className="muted">{address || missing}</span>
      </span>
    </label>
  );
  return (
    <>
      {option('email', 'Email', email, 'No email on record')}
      {option('whatsapp', 'WhatsApp', mobile, 'No mobile number on record')}
    </>
  );
}

/** What to tell the sender after Send: one line for what went out, one for what did not. */
export function deliveryResult({ emailDelivery, whatsappDelivery } = {}) {
  const sent = [];
  const problems = [];
  if (emailDelivery?.ok) sent.push(`emailed to ${emailDelivery.to}`);
  else if (emailDelivery) problems.push('Email was not sent. Check Email Centre, then use Email document.');
  if (whatsappDelivery?.ok) sent.push(`sent on WhatsApp to ${whatsappDelivery.to}`);
  else if (whatsappDelivery) problems.push(`Not sent on WhatsApp: ${whatsappDelivery.message}. You can use Copy Link instead.`);
  if (!sent.length && !problems.length) sent.push('ready. Use Copy Link to share it yourself');
  return { ok: sent.length ? `Document ${sent.join(' and ')}.` : '', problem: problems.join(' ') };
}
