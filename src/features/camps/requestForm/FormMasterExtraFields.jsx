/**
 * Extra Form Master fields on the public camp request form: the fields a form adds beyond the
 * standard camp request. Their answers are saved on the camp (formResponses).
 * The server decides which fields are extra (context.form.extraFieldKeys).
 */
import { evaluateShowWhen } from '../../masters/formFieldRuntime.js';

const INPUT_TYPE = {
  number: 'number',
  currency: 'number',
  date: 'date',
  time: 'time',
  phone: 'tel',
  email: 'email',
  url: 'url',
};

function ExtraField({ field, value, onChange }) {
  const label = (
    <>
      {field.label}
      {field.required ? <span className="camp-extra-field__req" aria-hidden="true"> *</span> : null}
    </>
  );
  const help = field.helpText ? <span className="camp-extra-field__help">{field.helpText}</span> : null;
  const className = field.width === 'full' || field.type === 'textarea' || field.type === 'checkbox_group' ? 'full' : undefined;
  const options = Array.isArray(field.options) ? field.options : [];

  if (field.type === 'checkbox') {
    return (
      <label className={`camp-extra-field__check ${className || ''}`.trim()}>
        <input
          type="checkbox"
          checked={value === true || value === 'true'}
          onChange={(e) => onChange(field.key, e.target.checked)}
        />
        {' '}
        {label}
        {help}
      </label>
    );
  }

  if (field.type === 'radio' || field.type === 'checkbox_group') {
    const multi = field.type === 'checkbox_group';
    const picked = multi ? (Array.isArray(value) ? value : []) : value;
    return (
      <fieldset className={`camp-extra-field__group ${className || ''}`.trim()}>
        <legend>{label}</legend>
        {options.map((opt) => (
          <label key={opt} className="camp-extra-field__option">
            <input
              type={multi ? 'checkbox' : 'radio'}
              name={`extra-${field.key}`}
              checked={multi ? picked.includes(opt) : picked === opt}
              onChange={(e) => {
                if (!multi) return onChange(field.key, opt);
                return onChange(field.key, e.target.checked ? [...picked, opt] : picked.filter((x) => x !== opt));
              }}
            />
            {' '}
            {opt}
          </label>
        ))}
        {help}
      </fieldset>
    );
  }

  let control;
  if (field.type === 'select') {
    control = (
      <select value={value ?? ''} onChange={(e) => onChange(field.key, e.target.value)} required={field.required}>
        <option value="">{field.placeholder || 'Select'}</option>
        {options.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
      </select>
    );
  } else if (field.type === 'textarea') {
    control = (
      <textarea
        value={value ?? ''}
        placeholder={field.placeholder || undefined}
        maxLength={field.maxLength || undefined}
        rows={3}
        onChange={(e) => onChange(field.key, e.target.value)}
        required={field.required}
      />
    );
  } else {
    control = (
      <input
        type={INPUT_TYPE[field.type] || 'text'}
        value={value ?? ''}
        placeholder={field.placeholder || undefined}
        maxLength={field.maxLength || undefined}
        min={field.min ?? undefined}
        max={field.max ?? undefined}
        onChange={(e) => onChange(field.key, e.target.value)}
        required={field.required}
      />
    );
  }

  return (
    <label className={className}>
      {label}
      {control}
      {help}
    </label>
  );
}

export function FormMasterExtraFields({ fields = [], values = {}, onChange }) {
  const visible = fields.filter((field) => !field.showWhen || evaluateShowWhen(field.showWhen, values));
  if (!visible.length) return null;
  const sections = [];
  for (const field of visible) {
    const title = field.section || 'Additional details';
    let section = sections.find((row) => row.title === title);
    if (!section) {
      section = { title, fields: [] };
      sections.push(section);
    }
    section.fields.push(field);
  }
  return (
    <div className="camp-request-form camp-extra-fields">
      {sections.map((section) => (
        <section key={section.title} aria-label={section.title}>
          <h3 className="camp-extra-fields__title">{section.title}</h3>
          <div className="form-grid camp-request-grid">
            {section.fields.map((field) => (
              <ExtraField key={field.key} field={field} value={values[field.key]} onChange={onChange} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export default FormMasterExtraFields;
