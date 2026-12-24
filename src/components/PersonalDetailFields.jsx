import { istTodayIso } from '../shared/istTime.js';
import { DateInput } from './ui/DateInput.jsx';

export const personalDetailsOf = (person) => ({
  dateOfBirth: person?.dateOfBirth || '',
  whatsappGreetings: Boolean(person?.whatsappGreetings),
});

const PAUSED = {
  stopped: 'Paused: they tapped Stop Greetings or stopped our messages on WhatsApp. This number will not get the card again.',
  unreachable: 'Paused: the card could not reach this number. Please check the number, then tick again.',
  no_reply: 'Paused: no reply to the birthday card two years in a row. Tick again to restart.',
};

/** Date of Birth and the greetings tick, the same for contacts, HCWs and employees. */
export default function PersonalDetailFields({ value, onChange, paused = '', disabled = false, tickClassName = '' }) {
  return (
    <>
      <DateInput
        label="Date of Birth"
        value={value.dateOfBirth}
        min="1900-01-01"
        max={istTodayIso()}
        disabled={disabled}
        onChange={(dateOfBirth) => onChange({ dateOfBirth })}
      />
      <label className={`personal-greetings-tick${tickClassName ? ` ${tickClassName}` : ''}`}>
        <input
          type="checkbox"
          checked={value.whatsappGreetings}
          disabled={disabled}
          onChange={(e) => onChange({ whatsappGreetings: e.target.checked })}
        />
        <span>Agreed to receive WhatsApp greetings, such as a birthday card
          {!value.whatsappGreetings && PAUSED[paused] ? <small className="personal-greetings-paused">{PAUSED[paused]}</small> : null}
        </span>
      </label>
    </>
  );
}
