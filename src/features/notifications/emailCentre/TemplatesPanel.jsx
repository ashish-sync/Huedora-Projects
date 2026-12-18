import { useEffect, useMemo, useRef, useState } from 'react';
import Button from '../../../components/ui/Button.jsx';
import ConfirmDialog from '../../../components/ui/ConfirmDialog.jsx';
import Input from '../../../components/ui/Input.jsx';
import { EmptyState } from '../../../components/ui/PageShell.jsx';
import { renderWithSamples, templateChanged, templateDraft, templatePlaceholders } from './tabs.js';

export default function TemplatesPanel({
  templates = [],
  triggers = [],
  onSave,
  saving,
  loading,
  initialCode = '',
  onDirtyChange,
}) {
  const [selectedCode, setSelectedCode] = useState(initialCode);
  const [draft, setDraft] = useState(() => templateDraft(null));
  const [query, setQuery] = useState('');
  const [view, setView] = useState('preview');
  const [pendingCode, setPendingCode] = useState(null);
  const lastField = useRef('text');
  const fieldRefs = { subject: useRef(null), html: useRef(null), text: useRef(null) };

  const selected = templates.find((t) => t.code === selectedCode) || null;
  const dirty = templateChanged(draft, selected);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  // Pick a template when the list loads or the selection disappears; refresh the draft after a save.
  useEffect(() => {
    if (!templates.length) return;
    const hit = templates.find((t) => t.code === selectedCode) || templates.find((t) => t.code === initialCode) || templates[0];
    setSelectedCode(hit.code);
    setDraft(templateDraft(hit));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templates]);

  const usedBy = useMemo(() => triggers.filter((t) => t.templateCode === selectedCode), [triggers, selectedCode]);
  const placeholders = useMemo(() => templatePlaceholders(selected ? { ...selected, ...draft } : null), [selected, draft]);
  const visible = templates.filter((t) => {
    const q = query.trim().toLowerCase();
    return !q || [t.name, t.code, t.description].some((v) => String(v || '').toLowerCase().includes(q));
  });

  const choose = (code) => {
    if (code === selectedCode) return;
    if (dirty) {
      setPendingCode(code);
      return;
    }
    const hit = templates.find((t) => t.code === code);
    setSelectedCode(code);
    setDraft(templateDraft(hit));
  };

  const insertPlaceholder = (name) => {
    const field = lastField.current;
    const el = fieldRefs[field]?.current;
    const token = `{{${name}}}`;
    setDraft((d) => {
      const value = d[field] || '';
      const start = el?.selectionStart ?? value.length;
      const end = el?.selectionEnd ?? value.length;
      return { ...d, [field]: value.slice(0, start) + token + value.slice(end) };
    });
    setView('edit');
  };

  if (!loading && !templates.length) {
    return <EmptyState title="No templates" description="Templates appear here once Email Centre has been set up on the server." />;
  }

  const previewSubject = renderWithSamples(draft.subject);
  const previewHtml = renderWithSamples(draft.html);

  return (
    <div className="ecx-templates">
      <aside className="card ecx-card ecx-card--flush ecx-templates__list" aria-label="Templates">
        <div className="ecx-templates__search">
          <input
            type="search"
            className="field-input"
            placeholder="Find a template"
            aria-label="Find a template"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <ul className="ecx-nav">
          {visible.map((t) => (
            <li key={t.code}>
              <button
                type="button"
                className={`ecx-nav__item${t.code === selectedCode ? ' is-active' : ''}`}
                aria-current={t.code === selectedCode ? 'true' : undefined}
                onClick={() => choose(t.code)}
              >
                <span className="ecx-nav__name">
                  {t.name}
                  {t.code === selectedCode && dirty ? <span className="ecx-tab__dot" aria-label="unsaved changes" /> : null}
                </span>
                <span className="muted ecx-nav__sub">{t.description || t.code}</span>
                {t.isActive === false ? <span className="badge tone-neutral">Off</span> : null}
              </button>
            </li>
          ))}
          {!visible.length ? <li className="muted ecx-empty">No templates match.</li> : null}
        </ul>
      </aside>

      <section className="card ecx-card ecx-templates__editor" aria-label="Template editor">
        {!selected ? (
          <p className="muted">Select a template.</p>
        ) : (
          <form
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
            <header className="ecx-card__head">
              <div>
                <h3>{selected.name}</h3>
                <span className="muted">
                  {usedBy.length
                    ? `Used by: ${usedBy.map((t) => t.name).join(', ')}`
                    : 'Not used by any notification rule'}
                </span>
              </div>
              <div className="ecx-segmented" role="tablist" aria-label="Editor view">
                <button type="button" role="tab" aria-selected={view === 'preview'} className={view === 'preview' ? 'is-active' : ''} onClick={() => setView('preview')}>Preview</button>
                <button type="button" role="tab" aria-selected={view === 'edit'} className={view === 'edit' ? 'is-active' : ''} onClick={() => setView('edit')}>Edit</button>
              </div>
            </header>

            {view === 'preview' ? (
              <div className="ecx-preview">
                <div className="ecx-preview__subject"><span className="muted">Subject</span> <strong>{previewSubject || 'No subject'}</strong></div>
                {draft.html ? (
                  <iframe className="ecx-email-frame" title="Template preview" sandbox="" srcDoc={previewHtml} />
                ) : (
                  <pre className="ecx-pre">{renderWithSamples(draft.text) || 'This template has no body yet.'}</pre>
                )}
                <p className="muted ecx-footnote">Preview uses sample values (for example “Asha Verma”) in place of the {'{{placeholders}}'}.</p>
              </div>
            ) : (
              <div className="ecx-form">
                <div className="ecx-grid-2">
                  <Input label="Name" value={draft.name} required onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
                  <Input label="Description" value={draft.description} onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))} />
                </div>
                <Input
                  ref={fieldRefs.subject}
                  label="Subject"
                  value={draft.subject}
                  required
                  onFocus={() => { lastField.current = 'subject'; }}
                  onChange={(e) => setDraft((d) => ({ ...d, subject: e.target.value }))}
                />
                {placeholders.length ? (
                  <div className="ecx-chips" aria-label="Insert a placeholder">
                    <span className="muted">Insert:</span>
                    {placeholders.map((p) => (
                      <button key={p} type="button" className="ecx-chip" onMouseDown={(e) => e.preventDefault()} onClick={() => insertPlaceholder(p)} title={`Insert {{${p}}} where the cursor is`}>
                        {`{{${p}}}`}
                      </button>
                    ))}
                  </div>
                ) : null}
                <label className="field">
                  <span>Plain-text version</span>
                  <textarea
                    ref={fieldRefs.text}
                    className="field-input ecx-code"
                    rows={6}
                    value={draft.text}
                    spellCheck={false}
                    onFocus={() => { lastField.current = 'text'; }}
                    onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
                  />
                </label>
                <details className="ecx-details">
                  <summary>HTML version (advanced)</summary>
                  <textarea
                    ref={fieldRefs.html}
                    className="field-input ecx-code"
                    rows={10}
                    value={draft.html}
                    spellCheck={false}
                    aria-label="HTML version"
                    onFocus={() => { lastField.current = 'html'; }}
                    onChange={(e) => setDraft((d) => ({ ...d, html: e.target.value }))}
                  />
                </details>
                <label className="ecx-check-row">
                  <input type="checkbox" checked={draft.isActive} onChange={(e) => setDraft((d) => ({ ...d, isActive: e.target.checked }))} />
                  <span>Template is in use (turn off to stop emails that rely on it)</span>
                </label>
              </div>
            )}

            <footer className={`ecx-savebar${dirty ? ' is-dirty' : ''}`}>
              <span className="muted">{dirty ? 'You have unsaved changes.' : 'All changes saved.'}</span>
              <div className="ecx-savebar__actions">
                <Button variant="secondary" disabled={!dirty || saving} onClick={() => setDraft(templateDraft(selected))}>Discard</Button>
                <Button type="submit" loading={saving} disabled={!dirty || !draft.name.trim() || !draft.subject.trim()}>Save template</Button>
              </div>
            </footer>
          </form>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(pendingCode)}
        title="Discard your changes?"
        message={`Your edits to “${selected?.name || ''}” are not saved yet.`}
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        confirmVariant="danger"
        onCancel={() => setPendingCode(null)}
        onConfirm={() => {
          const hit = templates.find((t) => t.code === pendingCode);
          setPendingCode(null);
          setSelectedCode(hit?.code || '');
          setDraft(templateDraft(hit));
        }}
      />
    </div>
  );
}
