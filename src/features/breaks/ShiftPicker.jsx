/** The shifts as large radio buttons. */
export default function ShiftPicker({ label, shifts, value, onChange, disabled }) {
  return (
    <fieldset className="shift-picker" disabled={disabled}>
      <legend>{label}</legend>
      {shifts.map((shift) => (
        <label key={shift.id}>
          <input type="radio" name="shift" value={shift.id} checked={value === shift.id} onChange={() => onChange(shift.id)} />
          <span>{shift.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
