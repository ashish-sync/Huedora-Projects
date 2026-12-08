import { EmptyState } from '../../../components/ui/PageShell.jsx';
import { triggerLevelTone } from './tabs.js';

export default function TriggersPanel({ triggers = [], onRequestToggle, loading }) {
  if (!loading && !triggers.length) {
    return (
      <EmptyState
        title="No triggers configured"
        description="Default notification triggers appear here after Email Centre initializes."
      />
    );
  }

  return (
    <section className="card ec-card">
      <header className="ec-card__header">
        <h2>Trigger controls</h2>
      </header>
      <p className="muted ec-card__lede">
        Changes apply immediately after confirmation. Prefer email only for critical
        action-required events.
      </p>
      <div className="table-wrap">
        <table className="ec-table">
          <thead>
            <tr>
              <th>Trigger</th>
              <th>Level</th>
              <th>Email mode</th>
              <th>Dedupe</th>
              <th>In-app</th>
              <th>Email</th>
            </tr>
          </thead>
          <tbody>
            {triggers.map((trigger) => (
              <tr key={trigger.code}>
                <td>
                  <strong>{trigger.name}</strong>
                  <div className="muted ec-cell-sub">{trigger.description}</div>
                  <div className="muted mono-sm">{trigger.code}</div>
                </td>
                <td>
                  <span className={`badge tone-${triggerLevelTone(trigger.level)}`}>
                    {trigger.level || '—'}
                  </span>
                </td>
                <td>{trigger.emailMode || '—'}</td>
                <td className="muted">{trigger.dedupeWindowMinutes || 0} min</td>
                <td>
                  <label className="ec-check ec-check--compact">
                    <input
                      type="checkbox"
                      checked={trigger.inAppEnabled !== false}
                      onChange={(e) =>
                        onRequestToggle(trigger, { inAppEnabled: e.target.checked })
                      }
                      aria-label={`${trigger.name} in-app`}
                    />
                    <span>On</span>
                  </label>
                </td>
                <td>
                  <label className="ec-check ec-check--compact">
                    <input
                      type="checkbox"
                      checked={trigger.emailEnabled === true}
                      onChange={(e) =>
                        onRequestToggle(trigger, { emailEnabled: e.target.checked })
                      }
                      aria-label={`${trigger.name} email`}
                    />
                    <span>On</span>
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
