import { useEffect, useMemo, useState } from 'react';
import Button from '../../../components/ui/Button.jsx';
import ModalShell from '../../../components/ui/ModalShell.jsx';
import { EmptyState } from '../../../components/ui/PageShell.jsx';
import FeedbackBanner from '../../../components/ui/FeedbackBanner.jsx';
import {
  groupRulesByModule,
  recipientRuleLabel,
  ruleDeliveryLabel,
  triggerLevelLabel,
  triggerLevelTone,
} from './tabs.js';

const FILTERS = [
  { id: 'all', label: 'All rules' },
  { id: 'email', label: 'Sending email' },
  { id: 'noemail', label: 'In-app only' },
];

function Toggle({ checked, onChange, label, disabled }) {
  return (
    <label className={`ecx-toggle${checked ? ' is-on' : ''}`}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled} aria-label={label} />
      <span className="ecx-toggle__track" aria-hidden="true"><span className="ecx-toggle__thumb" /></span>
    </label>
  );
}

export function RuleEditDialog({ rule, templateName, saving, onClose, onSave }) {
  const [mode, setMode] = useState('immediate');
  const [cadence, setCadence] = useState('daily');
  const [repeat, setRepeat] = useState(60);

  useEffect(() => {
    if (!rule) return;
    setMode(rule.emailMode === 'digest' ? 'digest' : 'immediate');
    setCadence(rule.digestCadence || 'daily');
    setRepeat(rule.dedupeWindowMinutes || 60);
  }, [rule]);

  if (!rule) return null;
  const repeatOk = Number.isInteger(Number(repeat)) && Number(repeat) >= 1 && Number(repeat) <= 10080;

  return (
    <ModalShell open onClose={onClose} titleId="ecx-rule-title" panelClassName="modal-card ecx-detail ecx-detail--narrow">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!repeatOk) return;
          onSave({ emailMode: mode, digestCadence: cadence, dedupeWindowMinutes: Number(repeat) });
        }}
      >
        <header className="ecx-detail__head">
          <h2 id="ecx-rule-title">Edit: {rule.name}</h2>
          <button type="button" className="ecx-icon-btn" onClick={onClose} aria-label="Close">×</button>
        </header>
        <p className="muted">{rule.description}</p>

        <fieldset className="ecx-fieldset">
          <legend>When should the email go out?</legend>
          <label className="ecx-radio">
            <input type="radio" name="mode" value="immediate" checked={mode === 'immediate'} onChange={() => setMode('immediate')} />
            <span><strong>Right away</strong><small className="muted">One email each time this happens. Best for things people must act on.</small></span>
          </label>
          <label className="ecx-radio">
            <input type="radio" name="mode" value="digest" checked={mode === 'digest'} onChange={() => setMode('digest')} />
            <span><strong>In a summary</strong><small className="muted">Collected into one email, so inboxes stay quiet.</small></span>
          </label>
          {mode === 'digest' && (
            <label className="field ecx-indent">
              <span>Summary frequency</span>
              <select className="field-input" value={cadence} onChange={(e) => setCadence(e.target.value)}>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </label>
          )}
        </fieldset>

        <label className="field">
          <span>Don&apos;t repeat the same alert within (minutes)</span>
          <input className="field-input" type="number" min={1} max={10080} value={repeat} onChange={(e) => setRepeat(e.target.value)} />
          {!repeatOk ? <small className="ecx-error-text">Between 1 and 10080 minutes (7 days).</small> : null}
        </label>

        <dl className="ecx-facts ecx-facts--compact">
          <div><dt>Who receives it</dt><dd>{recipientRuleLabel(rule.recipientRule)}</dd></div>
          <div><dt>Template</dt><dd>{templateName || rule.templateCode || 'None'}</dd></div>
        </dl>
        {!rule.emailEnabled ? (
          <FeedbackBanner variant="info">Email is off for this rule. These settings apply once you turn email on.</FeedbackBanner>
        ) : null}

        <footer className="ecx-detail__foot">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving} disabled={!repeatOk}>Save rule</Button>
        </footer>
      </form>
    </ModalShell>
  );
}

export default function RulesPanel({
  triggers = [],
  templates = [],
  loading,
  busy,
  emailSendingOn,
  onRequestToggle,
  onSaveRule,
  onOpenTemplate,
}) {
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState(null);
  const templateNames = useMemo(() => Object.fromEntries(templates.map((t) => [t.code, t.name])), [templates]);

  const visible = triggers.filter((t) =>
    filter === 'email' ? t.emailEnabled : filter === 'noemail' ? !t.emailEnabled : true,
  );
  const groups = groupRulesByModule(visible);

  if (!loading && !triggers.length) {
    return <EmptyState title="No notification rules yet" description="Rules appear here once Email Centre has been set up on the server." />;
  }

  return (
    <div className="ecx-stack">
      <div className="ecx-toolbar">
        <p className="muted ecx-intro">
          Each rule is an event in TYLO ONE. Choose whether people hear about it in the app, by email, or both.
        </p>
        <div className="ecx-pills" role="tablist" aria-label="Filter rules">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} className={`ecx-pill${filter === f.id ? ' is-active' : ''}`} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {!emailSendingOn ? (
        <FeedbackBanner variant="warning">
          Sending is paused in Email Centre, so rules with email on are only queueing emails for now.
        </FeedbackBanner>
      ) : null}

      {groups.map((group) => (
        <section key={group.id} className="card ecx-card ecx-card--flush" aria-labelledby={`ecx-group-${group.id}`}>
          <header className="ecx-group-head">
            <h3 id={`ecx-group-${group.id}`}>{group.label}</h3>
            <span className="muted">{group.rules.length} rule{group.rules.length === 1 ? '' : 's'}</span>
          </header>
          <div className="table-wrap">
            <table className="ecx-table ecx-rules">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Who receives it</th>
                  <th className="ecx-center">In-app</th>
                  <th className="ecx-center">Email</th>
                  <th>Email delivery</th>
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {group.rules.map((t) => {
                  const rowBusy = busy === `rule:${t.code}`;
                  return (
                    <tr key={t.code}>
                      <td>
                        <div className="ecx-rule-name">
                          <strong>{t.name}</strong>
                          <span className={`badge tone-${triggerLevelTone(t.level)}`}>{triggerLevelLabel(t.level)}</span>
                        </div>
                        <span className="muted ecx-cell-sub">{t.description || 'No description.'}</span>
                      </td>
                      <td>{recipientRuleLabel(t.recipientRule)}</td>
                      <td className="ecx-center">
                        <Toggle
                          checked={t.inAppEnabled !== false}
                          disabled={rowBusy}
                          label={`${t.name}: in-app alerts`}
                          onChange={(v) => onRequestToggle(t, { inAppEnabled: v })}
                        />
                      </td>
                      <td className="ecx-center">
                        <Toggle
                          checked={t.emailEnabled === true}
                          disabled={rowBusy}
                          label={`${t.name}: email`}
                          onChange={(v) => onRequestToggle(t, { emailEnabled: v })}
                        />
                      </td>
                      <td>
                        <span className={t.emailEnabled ? '' : 'muted'}>{ruleDeliveryLabel(t)}</span>
                        {t.templateCode ? (
                          <button type="button" className="ecx-link ecx-cell-sub" onClick={() => onOpenTemplate(t.templateCode)}>
                            Template: {templateNames[t.templateCode] || t.templateCode}
                          </button>
                        ) : null}
                      </td>
                      <td className="ecx-right">
                        <Button size="compact" variant="ghost" onClick={() => setEditing(t)} disabled={rowBusy}>Edit</Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      {!groups.length && !loading ? <p className="muted">No rules match this filter.</p> : null}

      <RuleEditDialog
        rule={editing}
        templateName={editing ? templateNames[editing.templateCode] : ''}
        saving={editing ? busy === `rule:${editing.code}` : false}
        onClose={() => setEditing(null)}
        onSave={async (patch) => {
          const ok = await onSaveRule(editing, patch);
          if (ok) setEditing(null);
        }}
      />
    </div>
  );
}
