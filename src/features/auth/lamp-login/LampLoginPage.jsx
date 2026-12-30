import { Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import EngineeredBy from '../../../components/EngineeredBy.jsx';
import { api } from '../../../shared/api.js';
import { TYLO_WEBSITE_URL } from '../../../shared/brandAssets.js';
import { useAuth } from '../../../shared/auth.jsx';
import LoginGlassCard from './LoginGlassCard.jsx';
import TyloLoginLogo from './TyloLoginLogo.jsx';
import LoginFeatureTiles from './LoginFeatureTiles.jsx';
import ZenGreeter from '../zen-greeter/ZenGreeter.jsx';
import './lamp-login.css';

const REMEMBER_KEY = 'tylo-lamp-login-email';

/** How long Zen's thumbs up shows before the home page opens. */
const THUMBS_UP_MS = 900;

/** The kind of box in use. Only the box is looked at, never what is in it. */
function fieldOf(element) {
  const input = element.closest?.('.ll-field')?.querySelector('input');
  if (!input) return '';
  return input.autocomplete.includes('password') ? 'password' : 'email';
}

/** The token of an emailed reset link: /login#reset=… */
const readResetToken = () => /^#reset=([\w.-]+)$/.exec(window.location.hash)?.[1] || '';

/**
 * TYLO One login — reference-aligned glass layout.
 * Soft medical ambience · brand + capability tiles · floating sign-in card.
 */
export default function LampLoginPage() {
  const { user, login, logout } = useAuth();
  const [resetToken, setResetToken] = useState(readResetToken);
  const [mode, setMode] = useState(resetToken ? 'link' : 'signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const [field, setField] = useState('');
  const [zenReady, setZenReady] = useState(false);
  /** '' | 'checking' | 'right': keeps this page open while Zen reacts to a sign-in. */
  const [welcome, setWelcome] = useState('');

  useEffect(() => {
    // Keep the link out of the address bar and the browser history.
    const hideLink = () => {
      if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname);
    };
    // A link pasted into a tab that already shows this page does not reload it.
    const onHashChange = () => {
      const token = readResetToken();
      if (!token) return;
      setResetToken(token);
      setMode('link');
      setError('');
      setSuccess('');
      hideLink();
    };
    hideLink();
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_KEY);
      if (saved) {
        setEmail(saved);
        setRememberMe(true);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (welcome !== 'right') return undefined;
    const timer = window.setTimeout(() => setWelcome(''), THUMBS_UP_MS);
    return () => window.clearTimeout(timer);
  }, [welcome]);

  if (user && !resetToken && !welcome) return <Navigate to="/" replace />;

  const switchMode = (next) => {
    setMode(next);
    setError('');
    setSuccess('');
  };

  const onSignIn = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      try {
        if (rememberMe) localStorage.setItem(REMEMBER_KEY, email.trim());
        else localStorage.removeItem(REMEMBER_KEY);
      } catch {
        /* ignore */
      }
      if (zenReady) setWelcome('checking');
      await login(email.trim(), password);
      if (zenReady) setWelcome('right');
    } catch (err) {
      setWelcome('');
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const onForgot = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api('/auth/forgot-password', { method: 'POST', body: { email: email.trim() } });
      setSuccess(`If ${email.trim()} has an account, a reset link is on its way. It works for 30 minutes. Check your spam folder too.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const assertNewPassword = () => {
    if (newPassword !== confirmPassword) throw new Error('New password and confirmation do not match.');
    if (newPassword.length < 12) throw new Error('New password must be at least 12 characters.');
  };

  const onLinkReset = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      assertNewPassword();
      await api('/auth/reset-password/link', { method: 'POST', body: { token: resetToken, newPassword } });
      if (user) await logout();
      setResetToken('');
      setNewPassword('');
      setConfirmPassword('');
      setMode('signin');
      setSuccess('Password changed. Sign in with your new password.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const onReset = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      assertNewPassword();
      await api('/auth/reset-password', {
        method: 'POST',
        body: {
          email: email.trim(),
          currentPassword,
          newPassword,
        },
      });
      setSuccess('Password updated. Sign in with your new password.');
      setPassword('');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMode('signin');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page lamp-login">
      <div className="ll-ambient" aria-hidden="true">
        <span className="ll-ambient__blob ll-ambient__blob--a" />
        <span className="ll-ambient__blob ll-ambient__blob--b" />
        <span className="ll-ambient__plus ll-ambient__plus--1" />
        <span className="ll-ambient__plus ll-ambient__plus--2" />
        <span className="ll-ambient__plus ll-ambient__plus--3" />
        <span className="ll-ambient__plus ll-ambient__plus--4" />
        <span className="ll-ambient__plus ll-ambient__plus--5" />
      </div>

      <div className="ll-stage">
        <section className="ll-brand-col" aria-label="TYLO One">
          <div className="ll-brand-inner">
            <TyloLoginLogo />
            <div className="ll-brand-copy">
              <h1 className="ll-headline">Clarity for every operation</h1>
              <p className="ll-sub">
                Sign in to manage camps, assets, documents, finance and{' '}
                <br />
                much more from one secure workspace built for Tylo Care.
              </p>
            </div>
            <LoginFeatureTiles />
          </div>
        </section>

        <section className="ll-auth-col" aria-label="Sign in">
          <div
            className="ll-card-shell"
            onFocus={(e) => setField(fieldOf(e.target))}
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setField(''); }}
          >
            {mode === 'reset' ? null : (
              <ZenGreeter
                field={field}
                result={(welcome === 'right' && 'right') || (error && 'wrong') || ''}
                onReady={setZenReady}
              />
            )}
            <LoginGlassCard
              mode={mode}
              onModeChange={switchMode}
              email={email}
              setEmail={setEmail}
              password={password}
              setPassword={setPassword}
              currentPassword={currentPassword}
              setCurrentPassword={setCurrentPassword}
              newPassword={newPassword}
              setNewPassword={setNewPassword}
              confirmPassword={confirmPassword}
              setConfirmPassword={setConfirmPassword}
              rememberMe={rememberMe}
              setRememberMe={setRememberMe}
              busy={busy || Boolean(welcome)}
              error={error}
              success={success}
              onSignIn={onSignIn}
              onReset={onReset}
              onForgot={onForgot}
              onLinkReset={onLinkReset}
            />
          </div>
        </section>
      </div>

      <footer className="ll-legal">
        <div className="ll-legal__inner">
          <span className="ll-legal__copy">
            © 2026{' '}
            <a
              className="ll-legal-brand"
              href={TYLO_WEBSITE_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Tylo Care Pvt. Ltd.
            </a>
          </span>
          <span className="ll-legal__links">
            <a href="/privacy">Privacy</a>
            <span className="ll-legal-sep" aria-hidden="true">
              ·
            </span>
            <a href="/support">Support</a>
            <span className="ll-legal-sep" aria-hidden="true">
              ·
            </span>
            <EngineeredBy as="span" className="engineered-by--login" />
          </span>
        </div>
      </footer>
    </div>
  );
}
