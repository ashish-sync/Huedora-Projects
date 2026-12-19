import { useState } from 'react';

function EyeIcon({ hidden }) {
  if (hidden) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
        <path d="M3 3l18 18" strokeLinecap="round" />
        <path
          d="M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.8 9.8 0 0 1 12 5c5 0 8.5 4.5 9.5 6-.4.6-1.1 1.6-2.2 2.7M6.1 6.1C4.2 7.5 2.9 9.3 2.5 11c1 1.5 4.5 6 9.5 6 1.2 0 2.3-.2 3.3-.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6S2.5 12 2.5 12Z" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
      <path d="m5 7.5 7 5.5 7-5.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <rect x="5" y="10.5" width="14" height="10" rx="2.2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" strokeLinecap="round" />
    </svg>
  );
}

function ShieldLockIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M12 3.5 19 6.5v5.2c0 4.4-2.9 7.6-7 9.3-4.1-1.7-7-4.9-7-9.3V6.5L12 3.5Z" strokeLinejoin="round" />
      <path d="M12 11.2v3.2M12 11.2a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8Z" strokeLinecap="round" />
    </svg>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  show,
  onToggle,
  placeholder,
}) {
  return (
    <div className="ll-field">
      <label htmlFor={id}>{label}</label>
      <div className="ll-input-wrap ll-input-wrap--icon">
        <span className="ll-input-icon" aria-hidden="true">
          <LockIcon />
        </span>
        <input
          id={id}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          placeholder={placeholder || 'Enter your password'}
          required
        />
        <button
          type="button"
          className="ll-eye"
          onClick={onToggle}
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
        >
          <EyeIcon hidden={show} />
        </button>
      </div>
    </div>
  );
}

function EmailField({ id, value, onChange }) {
  return (
    <div className="ll-field">
      <label htmlFor={id}>Email</label>
      <div className="ll-input-wrap ll-input-wrap--icon">
        <span className="ll-input-icon" aria-hidden="true">
          <MailIcon />
        </span>
        <input
          id={id}
          type="email"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="username"
          placeholder="Enter your email address"
          required
        />
      </div>
    </div>
  );
}

/**
 * Sign-in / reset card — floating glass surface under .lamp-login.
 */
export default function LoginGlassCard({
  mode,
  onModeChange,
  email,
  setEmail,
  password,
  setPassword,
  currentPassword,
  setCurrentPassword,
  newPassword,
  setNewPassword,
  confirmPassword,
  setConfirmPassword,
  rememberMe,
  setRememberMe,
  busy,
  error,
  success,
  onSignIn,
  onReset,
  onForgot,
  onLinkReset,
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const errorLine = error ? <p className="ll-error" role="alert">{error}</p> : null;

  if (mode === 'forgot') {
    return (
      <form className="ll-card" onSubmit={onForgot} data-allow-autocomplete="login" autoComplete="on" aria-labelledby="forgot-heading">
        <div className="ll-card-top">
          <div className="ll-card-heading">
            <h2 id="forgot-heading">Forgot your password?</h2>
            <p className="ll-card-lead">Enter your email and we will send you a link to choose a new one.</p>
          </div>
        </div>
        <div className="ll-fields">
          <EmailField id="forgot-email" value={email} onChange={setEmail} />
        </div>
        {success ? <p className="ll-success" role="status">{success}</p> : null}
        {errorLine}
        <button className="ll-submit" type="submit" disabled={busy}>
          {busy ? 'Sending…' : success ? 'Send it again' : 'Send reset link'}
        </button>
        <p className="ll-footer-link">
          <button type="button" className="ll-link" onClick={() => onModeChange('signin')}>Back to sign in</button>
        </p>
        <p className="ll-footer-link">
          <button type="button" className="ll-link" onClick={() => onModeChange('reset')}>I know my current password</button>
        </p>
      </form>
    );
  }

  if (mode === 'link') {
    return (
      <form className="ll-card" onSubmit={onLinkReset} data-allow-autocomplete="login" autoComplete="on" aria-labelledby="link-heading">
        <div className="ll-card-top">
          <div className="ll-card-heading">
            <h2 id="link-heading">Choose a new password</h2>
            <p className="ll-card-lead">Use at least 12 characters. You will be signed out everywhere else.</p>
          </div>
        </div>
        <div className="ll-fields">
          <PasswordField
            id="link-new"
            label="New password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
            show={showNew}
            onToggle={() => setShowNew((v) => !v)}
            placeholder="New password"
          />
          <PasswordField
            id="link-confirm"
            label="Confirm new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            show={showConfirm}
            onToggle={() => setShowConfirm((v) => !v)}
            placeholder="Confirm new password"
          />
        </div>
        {errorLine}
        <button className="ll-submit" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
        <p className="ll-footer-link">
          <button type="button" className="ll-link" onClick={() => onModeChange('forgot')}>Ask for a new link</button>
        </p>
      </form>
    );
  }

  if (mode === 'reset') {
    return (
      <form
        className="ll-card"
        onSubmit={onReset}
        data-allow-autocomplete="login"
        autoComplete="on"
        aria-labelledby="reset-heading"
      >
        <div className="ll-card-top">
          <div className="ll-card-heading">
            <h2 id="reset-heading">Reset password</h2>
            <p className="ll-card-lead">
              Confirm your current password, then choose a new one (at least 12 characters).
            </p>
          </div>
        </div>

        <div className="ll-fields">
          <EmailField id="reset-email" value={email} onChange={setEmail} />
          <PasswordField
            id="reset-current"
            label="Current password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            autoComplete="current-password"
            show={showCurrent}
            onToggle={() => setShowCurrent((v) => !v)}
            placeholder="Current password"
          />
          <PasswordField
            id="reset-new"
            label="New password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
            show={showNew}
            onToggle={() => setShowNew((v) => !v)}
            placeholder="New password"
          />
          <PasswordField
            id="reset-confirm"
            label="Confirm new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            show={showConfirm}
            onToggle={() => setShowConfirm((v) => !v)}
            placeholder="Confirm new password"
          />
        </div>

        {error ? (
          <p className="ll-error" role="alert">
            {error}
          </p>
        ) : null}

        <button className="ll-submit" type="submit" disabled={busy}>
          {busy ? 'Updating…' : 'Update password'}
        </button>

        <p className="ll-footer-link">
          <button type="button" className="ll-link" onClick={() => onModeChange('signin')}>
            Back to sign in
          </button>
        </p>
      </form>
    );
  }

  return (
    <form
      className="ll-card"
      onSubmit={onSignIn}
      data-allow-autocomplete="login"
      autoComplete="on"
      aria-labelledby="login-heading"
    >
      <div className="ll-card-top">
        <div className="ll-card-heading">
          <h2 id="login-heading">Welcome back</h2>
          <p className="ll-card-lead">Sign in to TYLO ONE</p>
        </div>
        <span className="ll-secure-badge">
          <ShieldLockIcon />
          Secure Access
        </span>
      </div>

      <div className="ll-fields">
        <EmailField id="login-email" value={email} onChange={setEmail} />
        <PasswordField
          id="login-password"
          label="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          show={showPassword}
          onToggle={() => setShowPassword((v) => !v)}
        />
      </div>

      <div className="ll-row">
        <label className="ll-remember">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
          />
          Remember me
        </label>
        <button type="button" className="ll-link" onClick={() => onModeChange('forgot')}>
          Forgot Password?
        </button>
      </div>

      {success ? (
        <p className="ll-success" role="status">
          {success}
        </p>
      ) : null}
      {error ? (
        <p className="ll-error" role="alert">
          {error}
        </p>
      ) : null}

      <button className="ll-submit" type="submit" disabled={busy}>
        {busy ? (
          'Signing in…'
        ) : (
          <>
            Sign In
            <span className="ll-submit-arrow" aria-hidden="true">
              →
            </span>
          </>
        )}
      </button>
    </form>
  );
}
