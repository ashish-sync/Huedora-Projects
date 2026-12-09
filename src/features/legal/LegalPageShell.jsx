import { Link } from 'react-router-dom';
import { BRAND_LOGO_ALT, BRAND_LOGO_HD_SRC } from '../../shared/brandAssets.js';
import './legalPages.css';

export default function LegalPageShell({ title, children, active = '', className = '' }) {
  return (
    <div className={`legal-page${className ? ` ${className}` : ''}`.trim()}>
      <div className="legal-page__shell">
        <header className="legal-page__top">
          <Link to="/login" className="legal-page__brand" aria-label="TYLO One home">
            <img
              className="legal-page__logo"
              src={BRAND_LOGO_HD_SRC}
              alt={BRAND_LOGO_ALT}
              width={208}
              height={78}
              decoding="async"
              fetchPriority="high"
              draggable={false}
            />
          </Link>
          <nav className="legal-page__nav" aria-label="Legal pages">
            <Link
              to="/privacy"
              className={`legal-page__nav-link${active === 'privacy' ? ' is-active' : ''}`}
              aria-current={active === 'privacy' ? 'page' : undefined}
            >
              Privacy
            </Link>
            <Link
              to="/support"
              className={`legal-page__nav-link${active === 'support' ? ' is-active' : ''}`}
              aria-current={active === 'support' ? 'page' : undefined}
            >
              Support
            </Link>
            <Link
              to="/proof"
              className={`legal-page__nav-link${active === 'proof' ? ' is-active' : ''}`}
              aria-current={active === 'proof' ? 'page' : undefined}
            >
              Verify
            </Link>
            <Link to="/login" className="legal-page__nav-link legal-page__nav-link--primary">
              Sign in
            </Link>
          </nav>
        </header>

        <article className="legal-page__card" aria-label={title}>
          {children}
        </article>
      </div>
    </div>
  );
}
