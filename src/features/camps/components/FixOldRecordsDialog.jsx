/**
 * Fix old records — for one client, show what still carries an old or differently written
 * name, then correct it. The preview changes nothing; Apply does the work.
 *
 * Server: GET / POST /camp-ops/clients/:id/fix-old-records. Issued finance documents,
 * signed agreements, verifications and sent emails always keep their original name.
 */
import { useEffect, useState } from 'react';
import ModalShell from '../../../components/ui/ModalShell.jsx';
import Button from '../../../components/ui/Button.jsx';
import FeedbackBanner from '../../../components/ui/FeedbackBanner.jsx';
import { clientApi } from '../campOpsApi.js';

function plural(count, word) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

function AreaList({ items }) {
  const rows = (items || []).filter((item) => item.count > 0);
  if (!rows.length) return null;
  return (
    <ul className="fix-records-list">
      {rows.map((item) => (
        <li key={item.label}>
          {item.label}: <strong>{item.count}</strong>
        </li>
      ))}
    </ul>
  );
}

const SUGGESTED = {
  former: 'Suggested: this programme had this name before.',
  spelling: 'Suggested: almost the same spelling.',
  order: 'Suggested: the same names in a different order.',
};

/** One set of camps that match no programme, and the programme they should use. */
function UnmappedGroup({ group, programs, value, canMove, onChange }) {
  const more = group.count - group.campIds.length;
  const names = [['Client', group.clientName], ['Division', group.division], ['Method', group.method]];
  const locked = Boolean(group.otherClient) && !canMove;
  return (
    <li className="fix-records-group">
      <dl className="fix-records-names">
        {names.map(([label, name]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{name || 'Blank'}</dd>
          </div>
        ))}
      </dl>
      <p className="fix-records-note">
        {plural(group.count, 'camp')}: {group.campIds.join(', ')}{more > 0 ? ` and ${more} more` : ''}
      </p>
      {group.otherClient ? (
        <p className="fix-records-note">Now under another client, “{group.otherClient}”. Check before moving.</p>
      ) : null}
      {locked ? (
        <p className="fix-records-note">Ask an administrator to move these camps.</p>
      ) : (
        <label className="fix-records-choice">
          Correct programme
          <select value={value} onChange={(e) => onChange(e.target.value)}>
            <option value="">Leave as they are</option>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>{[p.division, p.method].filter(Boolean).join(' – ')}</option>
            ))}
          </select>
        </label>
      )}
      {!locked && group.suggestion && value === group.suggestion.programId ? (
        <p className="fix-records-note">{SUGGESTED[group.suggestion.reason]}</p>
      ) : null}
    </li>
  );
}

export function FixOldRecordsDialog({ client, onClose, onFixed, canJoin = false }) {
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [joinIds, setJoinIds] = useState([]);
  /** Group key → programme id; '' leaves the group as it is. */
  const [chosen, setChosen] = useState({});

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const { data } = await clientApi.fixOldRecordsPreview(client._id);
        if (cancelled) return;
        setPreview(data?.data || null);
        // Suggestions start selected, except for camps that sit under another client.
        setChosen(Object.fromEntries((data?.data?.unmapped?.groups || [])
          .filter((g) => g.suggestion && !g.otherClient)
          .map((g) => [g.key, g.suggestion.programId])));
      } catch (err) {
        if (!cancelled) setError(err?.message || 'Could not check old records');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [client._id]);

  function toggleJoin(id) {
    setJoinIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function apply() {
    setApplying(true);
    setError('');
    try {
      const { data } = await clientApi.fixOldRecords(client._id, { joinClientIds: joinIds, mappings });
      const summary = data?.data || null;
      setResult(summary);
      onFixed?.(summary);
    } catch (err) {
      setError(err?.message || 'Could not fix old records');
    } finally {
      setApplying(false);
    }
  }

  const nameFixes = preview?.nameFixes?.total || 0;
  const divisionFixes = preview?.divisionFixes?.total || 0;
  const copies = preview?.copies || [];
  const unmapped = preview?.unmapped?.groups || [];
  const programs = preview?.unmapped?.programs || [];
  const mappings = unmapped.filter((g) => chosen[g.key]).map((g) => ({ key: g.key, programId: chosen[g.key] }));
  const nothingToDo = preview && !nameFixes && !divisionFixes && !copies.length && !unmapped.length;
  const canApply = preview && !result && (nameFixes > 0 || divisionFixes > 0 || joinIds.length > 0 || mappings.length > 0);

  return (
    <ModalShell
      open
      onClose={applying ? undefined : onClose}
      title={`Fix old records: ${client.name}`}
      panelClassName="modal-card fix-records-dialog"
    >
      <div className="confirm-body">
        <FeedbackBanner variant="error">{error}</FeedbackBanner>
        {loading ? <p className="modal-message">Checking linked records…</p> : null}

        {result ? (
          <FeedbackBanner variant="success">
            {result.total
              ? `Done. ${plural(result.total, 'record')} corrected${result.joined?.length ? `, and joined ${result.joined.join(', ')} into ${result.name}` : ''}.`
              : 'Done. Nothing needed changing.'}
            {result.failed ? ` ${plural(result.failed, 'record')} could not be changed.` : ''}
          </FeedbackBanner>
        ) : null}
        {result?.remapFailed?.length ? (
          <FeedbackBanner variant="warning">
            Not connected: {result.remapFailed.map((f) => `${f.campId} (${f.error})`).join(', ')}.
          </FeedbackBanner>
        ) : null}

        {!loading && !result && nothingToDo ? (
          <FeedbackBanner variant="success">All linked records already show “{client.name}”. Nothing to fix.</FeedbackBanner>
        ) : null}

        {!loading && !result && preview && !nothingToDo ? (
          <>
            <p className="modal-message">
              Nothing has been changed yet. Issued invoices and other finance documents, payments, signed agreements,
              verifications and sent emails always keep the name they were issued with.
            </p>

            {nameFixes > 0 ? (
              <section className="fix-records-section">
                <h3 className="fix-records-heading">{plural(nameFixes, 'record')} still show an old or differently written name</h3>
                <AreaList items={preview.nameFixes.areas} />
                <p className="fix-records-note">They will show “{preview.name}” and stay linked to this client from now on.</p>
              </section>
            ) : null}

            {divisionFixes > 0 ? (
              <section className="fix-records-section">
                <h3 className="fix-records-heading">{plural(divisionFixes, 'camp')} spell a division or method differently</h3>
                <p className="fix-records-note">They will use the spelling saved in Program Configuration.</p>
              </section>
            ) : null}

            {unmapped.length ? (
              <section className="fix-records-section">
                <h3 className="fix-records-heading">{plural(preview.unmapped.total, 'camp')} not matching any programme of this client</h3>
                <p className="fix-records-note">
                  {programs.length
                    ? 'Choose the correct programme for each set. The names and the link to the client change; saved amounts do not.'
                    : 'Add the correct programme in Program Configuration first, then open this again.'}
                </p>
                <ul className="fix-records-groups">
                  {unmapped.map((group) => (
                    <UnmappedGroup
                      key={group.key}
                      group={group}
                      programs={programs}
                      value={chosen[group.key] || ''}
                      canMove={canJoin}
                      onChange={(programId) => setChosen((prev) => ({ ...prev, [group.key]: programId }))}
                    />
                  ))}
                </ul>
              </section>
            ) : null}

            {copies.map((copy) => (
              <section key={copy.clientId} className="fix-records-section">
                <h3 className="fix-records-heading">Another copy of this client: “{copy.name}” ({copy.code})</h3>
                <AreaList items={copy.moves} />
                {copy.stays?.length ? (
                  <p className="fix-records-note">
                    These keep the copy&apos;s name as issued: {copy.stays.map((s) => `${s.label} ${s.count}`).join(', ')}.
                  </p>
                ) : null}
                {copy.conflicts?.length ? (
                  <FeedbackBanner variant="warning">
                    Cannot be joined yet: {copy.conflicts.join(' ')}
                  </FeedbackBanner>
                ) : canJoin ? (
                  <label className="fix-records-join">
                    <input
                      type="checkbox"
                      checked={joinIds.includes(copy.clientId)}
                      onChange={() => toggleJoin(copy.clientId)}
                    />
                    {' '}
                    Join into “{preview.name}”: move its {plural(copy.total, 'record')} here and archive the empty copy
                  </label>
                ) : (
                  <p className="fix-records-note">Ask an administrator to join this copy into “{preview.name}”.</p>
                )}
              </section>
            ))}
          </>
        ) : null}
      </div>

      <div className="confirm-actions modal-actions">
        <Button variant="secondary" disabled={applying} onClick={onClose}>
          {result || nothingToDo ? 'Close' : 'Cancel'}
        </Button>
        {!result && !nothingToDo ? (
          <Button variant="primary" loading={applying} disabled={!canApply || loading} onClick={apply}>
            Fix records
          </Button>
        ) : null}
      </div>
    </ModalShell>
  );
}

export default FixOldRecordsDialog;
