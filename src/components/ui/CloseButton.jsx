import { X } from 'lucide-react';

/** The Close button in the corner of every dialog, drawer and panel. `className` is only for placing it. */
export default function CloseButton({ onClick, label = 'Close', disabled = false, className = '' }) {
  return (
    <button
      type="button"
      className={`close-btn-std${className ? ` ${className}` : ''}`}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
    >
      <X size={18} aria-hidden="true" />
    </button>
  );
}
