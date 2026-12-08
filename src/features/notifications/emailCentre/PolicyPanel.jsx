import Button from '../../../components/ui/Button.jsx';
import Input from '../../../components/ui/Input.jsx';

export default function PolicyPanel({ settings, onChange, onSave, saving }) {
  const setField = (patch) => onChange({ ...settings, ...patch });
  const setDigest = (key, value) =>
    onChange({ ...settings, digest: { ...settings.digest, [key]: value } });
  const setDirectAdmin = (key, value) =>
    onChange({
      ...settings,
      directAdmin: { ...settings.directAdmin, [key]: value },
    });

  return (
    <section className="card ec-card">
      <header className="ec-card__header">
        <h2>Policy &amp; capacity</h2>
      </header>
      <p className="muted ec-card__lede">
        Keep outbound volume low. Immediate email should stay limited to critical action-required
        events.
      </p>
      <form
        className="ec-form"
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
      >
        <label className="ec-check">
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={(e) => setField({ enabled: e.target.checked })}
          />
          <span>Enable outbound email processing</span>
        </label>

        <Input
          label="Daily sending quota"
          type="number"
          min="1"
          value={settings.dailyQuota}
          onChange={(e) => setField({ dailyQuota: e.target.value })}
          required
        />

        <div className="ec-grid ec-grid--three">
          <label className="ec-check">
            <input
              type="checkbox"
              checked={settings.digest.daily}
              onChange={(e) => setDigest('daily', e.target.checked)}
            />
            <span>Daily digests</span>
          </label>
          <label className="ec-check">
            <input
              type="checkbox"
              checked={settings.digest.weekly}
              onChange={(e) => setDigest('weekly', e.target.checked)}
            />
            <span>Weekly digests</span>
          </label>
          <label className="ec-check">
            <input
              type="checkbox"
              checked={settings.digest.monthly}
              onChange={(e) => setDigest('monthly', e.target.checked)}
            />
            <span>Monthly digests</span>
          </label>
        </div>

        <div className="ec-grid ec-grid--two">
          <Input
            label="DirectAdmin daily limit"
            type="number"
            min="0"
            value={settings.directAdmin.dailyLimit}
            onChange={(e) => setDirectAdmin('dailyLimit', e.target.value)}
          />
          <Input
            label="Checked by"
            value={settings.directAdmin.checkedBy}
            onChange={(e) => setDirectAdmin('checkedBy', e.target.value)}
            placeholder="Administrator name"
          />
        </div>

        <label className="field">
          <span>DirectAdmin capacity notes</span>
          <textarea
            className="field-input"
            rows={3}
            value={settings.directAdmin.notes}
            onChange={(e) => setDirectAdmin('notes', e.target.value)}
            placeholder="Record the verified sending limit and any hosting constraints."
          />
        </label>

        <label className="field">
          <span>Administrative notes</span>
          <textarea
            className="field-input"
            rows={4}
            value={settings.adminNotes}
            onChange={(e) => setField({ adminNotes: e.target.value })}
            placeholder="Keep email volume deliberately low."
          />
        </label>

        <div className="ec-actions">
          <Button type="submit" loading={saving}>
            Save settings
          </Button>
        </div>
      </form>
    </section>
  );
}
