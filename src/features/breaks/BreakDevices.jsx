import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Plus, Trash2 } from 'lucide-react';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import Button from '../../components/ui/Button.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import DataTable, { CellStatus, CellText } from '../../components/ui/DataTable.jsx';
import { FeedbackAlerts } from '../../components/ui/FeedbackBanner.jsx';
import Input from '../../components/ui/Input.jsx';
import { api } from '../../shared/api.js';
import { formatDateTime } from '../../shared/dateFormat.js';

const COLUMNS = [
  { key: 'name', label: 'Employee', width: '32%', render: (row) => <CellText strong>{row.name}</CellText> },
  { key: 'pc', label: 'PC', width: '26%', render: (row) => <CellText>{row.pcName}</CellText> },
  { key: 'joined', label: 'Status', width: '18%', render: (row) => <CellStatus tone={row.joined ? 'ok' : 'warn'}>{row.joined ? 'Connected' : 'Waiting for code'}</CellStatus> },
  { key: 'seen', label: 'Last heard from', width: '24%', render: (row) => <CellText>{row.lastSeenAt ? formatDateTime(new Date(row.lastSeenAt).toISOString()) : 'Never'}</CellText> },
];

const EMPTY = { userId: '', pcName: '' };

/** Approved PCs: add one, get a new code, or remove one. */
export default function BreakDevices() {
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState(EMPTY);
  const [issued, setIssued] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => api('/breaks/devices').then((res) => setData(res.data), (err) => setError(err.message)), []);
  useEffect(() => { load(); }, [load]);

  async function run(work) {
    setBusy(true);
    setError('');
    try {
      await work();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const approve = ({ userId, pcName }, name) => run(async () => {
    const res = await api('/breaks/devices', { method: 'POST', body: { userId, pcName } });
    setIssued({ code: res.data.code, name, pcName });
    setDraft(EMPTY);
  });

  async function remove() {
    await run(() => api(`/breaks/devices/${removing.userId}`, { method: 'DELETE' }));
    setRemoving(null);
  }

  const devices = data?.devices || [];
  const taken = new Set(devices.map((d) => d.userId));
  const people = (data?.people || []).filter((p) => !taken.has(p.id));

  function submit(event) {
    event.preventDefault();
    approve(draft, people.find((p) => p.id === draft.userId)?.name);
  }

  return (
    <>
      <FeedbackAlerts error={error} />
      {issued ? (
        <section className="card break-code" role="status">
          <p>Code for <strong>{issued.name}</strong> ({issued.pcName})</p>
          <strong className="break-code__value">{issued.code}</strong>
          <p className="muted">
            On that PC, right-click <strong>install.cmd</strong>, choose Run as administrator and type this code.
            It works once, within 24 hours, and is not shown again.
          </p>
          <Button variant="secondary" size="compact" onClick={() => setIssued(null)}>Done</Button>
        </section>
      ) : null}
      <form className="card break-add" onSubmit={submit}>
        <div className="field">
          <label htmlFor="break-employee">Employee</label>
          <AdaptiveSelect id="break-employee" aria-label="Employee" value={draft.userId} onChange={(e) => setDraft((d) => ({ ...d, userId: e.target.value }))}>
            <option value="">Choose an employee</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </AdaptiveSelect>
        </div>
        <Input
          label="PC name"
          maxLength={60}
          placeholder="For example Desk 4"
          value={draft.pcName}
          onChange={(e) => setDraft((d) => ({ ...d, pcName: e.target.value }))}
        />
        <Button type="submit" loading={busy} disabled={!draft.userId || !draft.pcName.trim()}><Plus size={16} aria-hidden="true" /> Add PC</Button>
      </form>
      <DataTable
        label="Approved PCs"
        columns={COLUMNS}
        rows={devices}
        rowKey={(row) => row.userId}
        rowName={(row) => row.name}
        actions={(row) => [
          { key: 'code', label: 'New code', icon: KeyRound, onClick: () => approve(row, row.name) },
          { key: 'remove', label: 'Remove PC', icon: Trash2, danger: true, onClick: () => setRemoving(row) },
        ]}
        loading={!data && !error}
        empty={{ title: 'No PCs added yet', description: 'Choose an employee and name their PC to get a code.' }}
      />
      <ConfirmDialog
        open={Boolean(removing)}
        title="Remove this PC?"
        message={removing ? `${removing.name}'s PC will stop counting breaks at once. Past breaks are kept.` : ''}
        confirmLabel="Remove PC"
        confirmVariant="danger"
        loading={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={remove}
      />
    </>
  );
}
