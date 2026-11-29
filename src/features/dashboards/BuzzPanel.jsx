/**
 * Buzz — TYLO ONE internal social space (Home bottom-right panel).
 * Placeholder shell for updates, polls, and company announcements.
 */
export default function BuzzPanel() {
  return (
    <section className="tylo-home-panel tylo-home-buzz-panel" aria-label="Buzz">
      <div className="tylo-home-card-head">
        <div className="tylo-home-card-head-left">
          <span className="tylo-home-card-head-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z" />
            </svg>
          </span>
          <div>
            <h2 className="tylo-home-card-title">Buzz</h2>
            <p className="tylo-home-card-subtitle">
              Internal updates, polls, and company announcements
            </p>
          </div>
        </div>
      </div>

      <div className="tylo-home-buzz-body">
        <div className="tylo-home-buzz-empty">
          <strong>Buzz is coming soon</strong>
          <span>
            Share team updates, react to posts, join polls, and stay informed through
            official announcements — without leaving TYLO ONE.
          </span>
        </div>
      </div>
    </section>
  );
}
