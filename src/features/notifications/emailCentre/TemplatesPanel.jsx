import { useEffect, useState } from 'react';
import Button from '../../../components/ui/Button.jsx';
import Input from '../../../components/ui/Input.jsx';
import { EmptyState } from '../../../components/ui/PageShell.jsx';

function draftFromTemplate(template) {
  if (!template) {
    return {
      code: '',
      name: '',
      description: '',
      subject: '',
      html: '',
      text: '',
      isActive: true,
      category: '',
    };
  }
  return {
    code: template.code || '',
    name: template.name || '',
    description: template.description || '',
    subject: template.subject || '',
    html: template.html || '',
    text: template.text || '',
    isActive: template.isActive !== false,
    category: template.category || '',
  };
}

export default function TemplatesPanel({
  templates = [],
  onSave,
  saving,
  loading,
}) {
  const [selectedCode, setSelectedCode] = useState('');
  const [draft, setDraft] = useState(() => draftFromTemplate(null));

  useEffect(() => {
    if (!templates.length) {
      setSelectedCode('');
      setDraft(draftFromTemplate(null));
      return;
    }
    setSelectedCode((prev) => {
      const stillThere = templates.some((t) => t.code === prev);
      const next = stillThere ? templates.find((t) => t.code === prev) : templates[0];
      setDraft(draftFromTemplate(next));
      return next.code;
    });
  }, [templates]);

  const selectTemplate = (code) => {
    const hit = templates.find((t) => t.code === code);
    if (!hit) return;
    setSelectedCode(code);
    setDraft(draftFromTemplate(hit));
  };

  if (!loading && !templates.length) {
    return (
      <EmptyState
        title="No templates"
        description="Default email templates will appear here after Email Centre initializes."
      />
    );
  }

  return (
    <div className="ec-templates">
      <aside className="card ec-card ec-templates__list" aria-label="Templates">
        <header className="ec-card__header">
          <h2>Templates</h2>
        </header>
        <ul className="ec-template-nav">
          {templates.map((template) => (
            <li key={template.code}>
              <button
                type="button"
                className={`ec-template-nav__item${selectedCode === template.code ? ' is-active' : ''}`}
                onClick={() => selectTemplate(template.code)}
              >
                <span className="ec-template-nav__name">{template.name}</span>
                <span className={`badge tone-${template.isActive !== false ? 'ok' : 'neutral'}`}>
                  {template.isActive !== false ? 'Active' : 'Disabled'}
                </span>
                <span className="muted mono-sm">{template.code}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className="card ec-card ec-templates__editor">
        <header className="ec-card__header">
          <h2>Edit template</h2>
        </header>
        {!draft.code ? (
          <p className="muted">Select a template to edit.</p>
        ) : (
          <form
            className="ec-form"
            onSubmit={(e) => {
              e.preventDefault();
              onSave(draft.code, {
                name: draft.name,
                description: draft.description,
                subject: draft.subject,
                html: draft.html,
                text: draft.text,
                isActive: draft.isActive,
              });
            }}
          >
            <Input
              label="Name"
              value={draft.name}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              required
            />
            <Input
              label="Description"
              value={draft.description}
              onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
            />
            <Input
              label="Subject"
              value={draft.subject}
              onChange={(e) => setDraft((d) => ({ ...d, subject: e.target.value }))}
              required
            />
            <label className="field">
              <span>HTML body</span>
              <textarea
                className="field-input ec-code-area"
                rows={8}
                value={draft.html}
                onChange={(e) => setDraft((d) => ({ ...d, html: e.target.value }))}
                spellCheck={false}
              />
            </label>
            <label className="field">
              <span>Text body</span>
              <textarea
                className="field-input ec-code-area"
                rows={6}
                value={draft.text}
                onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
                spellCheck={false}
              />
            </label>
            <label className="ec-check">
              <input
                type="checkbox"
                checked={draft.isActive}
                onChange={(e) => setDraft((d) => ({ ...d, isActive: e.target.checked }))}
              />
              <span>Template active</span>
            </label>

            <div className="ec-preview">
              <h3>Preview</h3>
              <p>
                <strong>Subject:</strong> {draft.subject || '—'}
              </p>
              <pre className="ec-preview__text">{draft.text || '(empty text body)'}</pre>
            </div>

            <div className="ec-actions">
              <Button type="submit" loading={saving}>
                Save template
              </Button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
