import { EmptyState } from '../../../components/ui/PageShell.jsx';
import { emailModeLabel, triggerLevelLabel, triggerLevelTone } from './tabs.js';

export default function TriggersPanel({ triggers = [], onRequestToggle, loading }) {
  if (!loading && !triggers.length) {
    return (
      <EmptyState
        title="No notification types yet"
        description="Notification types show up here once Email Centre is set up."
      />
    );
  }

  return (
    <div className="ec-panel">
      <header className="ec-section-intro">
        <h2 className="ec-section-intro__title">What can send email</h2>
        <p className="muted ec-section-intro__lede">
          Turn email on only when people need to act. Keep in-app alerts on for everything else.
        </p>
      </header>

      <div className="ec-trigger-grid" aria-busy={loading}>
        {triggers.map((trigger) => {
          const emailOn = trigger.emailEnabled === true;
          const inAppOn = trigger.inAppEnabled !== false;
          return (
            <article key={trigger.code} className="card ec-card ec-trigger-card">
              <div className="ec-trigger-card__top">
                <div className="ec-trigger-card__titles">
                  <h3>{trigger.name}</h3>
                  <p className="muted">{trigger.description || 'No description.'}</p>
                </div>
                <span className={`badge tone-${triggerLevelTone(trigger.level)}`}>
                  {triggerLevelLabel(trigger.level)}
                </span>
              </div>

              <p className="ec-trigger-card__meta muted">
                {emailModeLabel(trigger.emailMode)}
                {trigger.dedupeWindowMinutes
                  ? ` · avoids repeats for ${trigger.dedupeWindowMinutes} min`
                  : ''}
              </p>

              <div className="ec-trigger-card__toggles">
                <label className={`ec-toggle-chip${inAppOn ? ' is-on' : ''}`}>
                  <input
                    type="checkbox"
                    checked={inAppOn}
                    onChange={(e) =>
                      onRequestToggle(trigger, { inAppEnabled: e.target.checked })
                    }
                    aria-label={`${trigger.name} in-app`}
                  />
                  <span>In-app {inAppOn ? 'on' : 'off'}</span>
                </label>
                <label className={`ec-toggle-chip${emailOn ? ' is-on is-email' : ''}`}>
                  <input
                    type="checkbox"
                    checked={emailOn}
                    onChange={(e) =>
                      onRequestToggle(trigger, { emailEnabled: e.target.checked })
                    }
                    aria-label={`${trigger.name} email`}
                  />
                  <span>Email {emailOn ? 'on' : 'off'}</span>
                </label>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
