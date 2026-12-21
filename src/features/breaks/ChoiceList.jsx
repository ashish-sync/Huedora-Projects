import { useId } from 'react';

/** A few choices as large radio buttons. */
export default function ChoiceList({ label, choices, value, onChange, disabled }) {
  const group = useId();
  return (
    <fieldset className="choice-list" disabled={disabled}>
      <legend>{label}</legend>
      {choices.map((choice) => (
        <label key={choice.id}>
          <input type="radio" name={group} value={choice.id} checked={value === choice.id} onChange={() => onChange(choice.id)} />
          <span>{choice.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
