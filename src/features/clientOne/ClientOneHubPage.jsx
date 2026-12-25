import { Eye, Settings } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DataTable, { CellActive, CellText } from '../../components/ui/DataTable.jsx';
import PageShell, { FeedbackAlerts } from '../../components/ui/PageShell.jsx';
import MasterFilterShell from '../../components/masters/MasterFilterShell.jsx';
import MasterSearchField from '../../components/masters/MasterSearchField.jsx';
import { clientMasterApi } from '../camps/campOpsApi.js';
import { MODULE } from '../../shared/labels.js';
import { MODULE_PATH } from '../../shared/moduleRoutes.js';
import { setClientOneSession, clearClientOneSession } from './clientOneSession.js';
import './clientOne.css';

function programmeLabel(row) {
  const parts = [
    row.clientName,
    row.programName || row.drugTherapyName,
    row.campName,
  ].filter(Boolean);
  return parts.join(' · ') || 'Programme';
}

export default function ClientOneHubPage() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [openingId, setOpeningId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    setError('');
    (async () => {
      const collected = [];
      let page = 1;
      let pages = 1;
      while (page <= pages && page <= 30) {
        const res = await clientMasterApi.list({ page, limit: 100 });
        const body = res?.data || {};
        const list = Array.isArray(body.data) ? body.data : (Array.isArray(body) ? body : []);
        collected.push(...list);
        pages = Number(body.pagination?.pages || body.meta?.pages || 1);
        if (!list.length) break;
        page += 1;
      }
      return collected;
    })()
      .then((list) => {
        if (cancelled) return;
        setRows(list);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || 'Could not load programmes');
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => { cancelled = true; };
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) => {
      const hay = [
        row.clientName,
        row.programName,
        row.drugTherapyName,
        row.campName,
        row.clientCode,
      ].filter(Boolean).join(' ').toLowerCase();
      return hay.includes(needle);
    });
  }, [rows, q]);

  async function openPreview(row) {
    if (!row?._id || openingId) return;
    setOpeningId(row._id);
    setError('');
    try {
      clearClientOneSession('preview');
      const res = await clientMasterApi.previewClientOne(row._id);
      // campOpsApi asAxios wraps the JSON body — server `{ data: session }` → `res.data.data`.
      const data = res?.data?.data || res?.data || {};
      if (!data.token) throw new Error('Preview session was not issued');
      setClientOneSession({
        token: data.token,
        expiresAt: data.expiresAt,
        client: data.client,
        features: data.features || data.client?.features,
        mode: 'preview',
      }, 'preview');
      navigate(`/client-one/preview/${encodeURIComponent(row._id)}`);
    } catch (err) {
      setError(err?.message || 'Could not open Client One preview');
    } finally {
      setOpeningId('');
    }
  }

  const columns = [
    { key: 'client', label: 'Client', width: '30%', render: (row) => <CellText strong>{row.clientName}</CellText> },
    { key: 'division', label: 'Division / Therapy', width: '30%', render: (row) => <CellText>{row.programName || row.drugTherapyName}</CellText> },
    { key: 'method', label: 'Method', render: (row) => <CellText>{row.campName}</CellText> },
    { key: 'status', label: 'Status', render: (row) => <CellActive active={row.isActive !== false} /> },
  ];

  return (
    <PageShell
      className="client-one-hub"
      breadcrumbs={[{ to: '/', label: MODULE.HOME }, { label: MODULE.CLIENT_ONE }]}
      title={MODULE.CLIENT_ONE}
      description="See the portal as a client sees it, or set up a programme's access."
    >
      <MasterFilterShell>
        <MasterSearchField
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search client, division, method…"
          aria-label="Find programme"
        />
      </MasterFilterShell>

      <FeedbackAlerts error={error} />

      <DataTable
        label="Client One programmes"
        columns={columns}
        rows={filtered}
        rowKey={(row) => row._id}
        rowName={programmeLabel}
        loading={busy}
        empty={q.trim()
          ? { title: 'No programmes match this search', description: 'Try a client name, division or method.' }
          : { title: 'No programmes yet', description: 'Add a client in Master One to give them a portal.' }}
        actions={(row) => [
          {
            label: 'Preview portal',
            icon: Eye,
            disabled: Boolean(openingId) || row.isActive === false,
            hint: row.isActive === false ? 'This programme is inactive' : undefined,
            onClick: () => openPreview(row),
          },
          {
            label: 'Configure',
            icon: Settings,
            to: `${MODULE_PATH.MASTER_ONE}/client-masters/${row._id}/edit`,
          },
        ]}
      />

      <section className="card client-one-access-note">
        <h2>How clients sign in</h2>
        <p className="muted">
          Clients open <code>{`${window.location.origin}/client-one`}</code> or their own link, then enter the programme PIN.
          To create or change a PIN, choose Configure on the programme and open Client One access.
        </p>
      </section>
    </PageShell>
  );
}
