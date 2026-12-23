import { useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import Button from '../../../components/ui/Button.jsx';
import { formatDay, templateFieldLabels, templatePreview, templateState, templateTitle } from '../whatsappUtils.js';
import MessagePreview from './MessagePreview.jsx';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'approved', label: 'Approved' },
  { id: 'review', label: 'In review' },
  { id: 'rejected', label: 'Rejected' },
];
const PILL = { approved: 'wa-pill--ok', review: 'wa-pill--warn', rejected: 'wa-pill--error', other: '' };

function noteFor(t, state) {
  if (state.key === 'rejected') return t.rejectedReason ? `Meta's reason: ${templateTitle(t.rejectedReason.toLowerCase())}` : 'Meta did not give a reason.';
  if (state.key !== 'approved') return '';
  if (!t.analysis?.supportedInPhase1) return 'Has a picture or other content Tylo One cannot send yet.';
  if (t.analysis.linkButton) return 'Sent by Tylo One only, because its button opens each person\'s own page.';
  if (t.category === 'MARKETING') return 'Marketing: only for people who agreed to marketing messages.';
  return 'Ready to use in New message.';
}

function TemplateCard({ template: t }) {
  const state = templateState(t);
  const note = noteFor(t, state);
  const params = templateFieldLabels(t.analysis?.bodyText).map((label) => `[${label}]`);
  const headerParams = templateFieldLabels(t.analysis?.headerText).map((label) => `[${label}]`);
  return (
    <li className="wa-template">
      <header>
        <h3>{templateTitle(t.name)}</h3>
        <span className={`wa-pill ${PILL[state.key]}`}>{state.label}</span>
      </header>
      <MessagePreview {...templatePreview(t, { params, headerParams })} label={`${templateTitle(t.name)} preview`} />
      {note && <p className="wa-muted">{note}</p>}
    </li>
  );
}

export default function TemplatesPanel({ templates = [], canManage, syncing, onSync }) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const counts = useMemo(() => {
    const out = { all: templates.length };
    for (const t of templates) out[templateState(t).key] = (out[templateState(t).key] || 0) + 1;
    return out;
  }, [templates]);
  const q = query.trim().toLowerCase().replace(/_/g, ' ');
  const shown = templates.filter((t) => (filter === 'all' || templateState(t).key === filter)
    && (!q || `${t.name.replace(/_/g, ' ')} ${t.analysis?.bodyText || ''}`.toLowerCase().includes(q)));
  const checkedAt = templates.map((t) => t.syncedAt).filter(Boolean).sort().at(-1);

  return (
    <section className="wa-panel" aria-label="Templates">
      <div className="wa-toolbar">
        <label className="wa-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search templates" aria-label="Search templates" />
        </label>
        <div className="wa-chips" role="group" aria-label="Show">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" className={filter === f.id ? 'is-active' : ''} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label} <span className="wa-chips__n">{counts[f.id] || 0}</span>
            </button>
          ))}
        </div>
        {canManage && <Button variant="secondary" onClick={onSync} loading={syncing} loadingText="Refreshing…"><RefreshCw size={16} aria-hidden="true" /> Refresh from Meta</Button>}
      </div>
      <p className="wa-muted">
        These are the messages Tylo Care may send first. Meta approves each one. Tylo One checks for changes by itself
        {checkedAt ? `; last checked ${formatDay(checkedAt).toLowerCase()}` : ''}.
      </p>
      {shown.length === 0
        ? <div className="wa-empty"><strong>No templates to show</strong><p>{templates.length ? 'Try another search or filter.' : canManage ? 'Use Refresh from Meta to load them.' : 'Ask an admin to load them from Meta.'}</p></div>
        : <ul className="wa-templates">{shown.map((t) => <TemplateCard key={t.id} template={t} />)}</ul>}
    </section>
  );
}
