import FeedbackBanner from '../../../components/ui/FeedbackBanner.jsx';
import { EmptyState } from '../../../components/ui/PageShell.jsx';
import {
  groupRulesByModule,
  recipientRuleLabel,
  ruleDeliveryLabel,
  triggerLevelLabel,
  triggerLevelTone,
} from './tabs.js';

function Toggle({ checked, onChange, label, disabled }) {
  return (
    <label className={`ecx-toggle${checked ? ' is-on' : ''}`}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled} aria-label={label} />
      <span className="ecx-toggle__track" aria-hidden="true"><span className="ecx-toggle__thumb" /></span>
    </label>
  );
}

export default function RulesPanel({
  triggers = [],
  templates = [],
  loading,
  busy,
  emailSendingOn,
  onRequestToggle,
  onOpenTemplate,
}) {
  const templateNames = Object.fromEntries(templates.map((t) => [t.code, t.name]));

  if (!loading && !triggers.length) {
    return <EmptyState title="No email rules yet" description="Rules appear here once Email Centre has been set up on the server." />;
  }

  return (
    <div className="ecx-stack">
      <p className="muted ecx-intro">
        These are the only emails TYLO ONE sends: critical and formal messages. Turning one off stops new emails of that kind.
      </p>

      {!loading && !emailSendingOn ? (
        <FeedbackBanner variant="warning">
          Sending is paused in Email Centre, so emails wait in the queue. Password reset links still go out.
        </FeedbackBanner>
      ) : null}

      {groupRulesByModule(triggers).map((group) => (
        <section key={group.id} className="card ecx-card ecx-card--flush" aria-labelledby={`ecx-group-${group.id}`}>
          <header className="ecx-group-head">
            <h3 id={`ecx-group-${group.id}`}>{group.label}</h3>
          </header>
          <div className="table-wrap">
            <table className="ecx-table ecx-rules">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Who receives it</th>
                  <th>When</th>
                  <th className="ecx-center">On / off</th>
                </tr>
              </thead>
              <tbody>
                {group.rules.map((t) => (
                  <tr key={t.code}>
                    <td>
                      <div className="ecx-rule-name">
                        <strong>{t.name}</strong>
                        <span className={`badge tone-${triggerLevelTone(t.level)}`}>{triggerLevelLabel(t.level)}</span>
                      </div>
                      <span className="muted ecx-cell-sub">{t.description}</span>
                    </td>
                    <td>{recipientRuleLabel(t.recipientRule)}</td>
                    <td>
                      <span className={t.emailEnabled ? '' : 'muted'}>{ruleDeliveryLabel(t)}</span>
                      {t.templateCode ? (
                        <button type="button" className="ecx-link ecx-cell-sub" onClick={() => onOpenTemplate(t.templateCode)}>
                          Template: {templateNames[t.templateCode] || t.templateCode}
                        </button>
                      ) : null}
                    </td>
                    <td className="ecx-center">
                      {t.alwaysOn ? (
                        <span className="muted">Always on</span>
                      ) : (
                        <Toggle
                          checked={t.emailEnabled === true}
                          disabled={busy === `rule:${t.code}`}
                          label={`${t.name}: email`}
                          onChange={(v) => onRequestToggle(t, v)}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
