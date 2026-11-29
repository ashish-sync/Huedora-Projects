/**
 * Shared form layout primitives — grid, section, actions.
 * Prefer these over module-specific grid class names for new work.
 */

export function FormSection({ title, children, className = '', open = true }) {
  return (
    <section className={`tylo-form-section cd-form-section${open ? ' is-open' : ''} ${className}`.trim()}>
      {title ? <h4 className="tylo-form-section__title cd-section-title">{title}</h4> : null}
      {children}
    </section>
  );
}

export function FormGrid({ columns = 2, children, className = '' }) {
  const colClass =
    columns === 1
      ? 'tylo-form-grid--1'
      : columns === 3
        ? 'tylo-form-grid--3'
        : columns === 4
          ? 'tylo-form-grid--4'
          : '';
  // Keep cd-form-grid for modules already styled against it
  return (
    <div className={`tylo-form-grid cd-form-grid ${colClass} ${className}`.trim()}>
      {children}
    </div>
  );
}

export function FormActions({ children, between = false, className = '' }) {
  return (
    <div
      className={`form-actions tylo-form-shell__footer${between ? ' tylo-form-shell__footer--between form-actions--between' : ''} ${className}`.trim()}
    >
      {children}
    </div>
  );
}

export function FormFieldSpan({ span = 'full', children, className = '' }) {
  const spanClass =
    span === 2 || span === '2'
      ? 'tylo-form-span-2 cd-span-2'
      : span === 3 || span === '3'
        ? 'tylo-form-span-3'
        : 'tylo-form-span-full form-span-full';
  return <div className={`${spanClass} ${className}`.trim()}>{children}</div>;
}
