import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity, Bell, Boxes, ChevronRight, ClipboardList, Contact, Database, FileText, FolderUp, IndianRupee, LayoutGrid,
  PackageCheck, ShieldCheck, Tent, Truck, Users,
} from 'lucide-react';
import { BarBreakdown, Panel } from './opsDashboardParts.jsx';
import { formatQty } from './opsOverviewModel.js';

const MODULE_ICONS = {
  assets: Boxes,
  agreements: FileText,
  contacts: Contact,
  verifications: ShieldCheck,
  camps: Tent,
  'asset-requests': ClipboardList,
  logistics: Truck,
  finance: IndianRupee,
  'master-data': Database,
  movements: PackageCheck,
  imports: FolderUp,
  notifications: Bell,
  audit: Activity,
  users: Users,
};

const VISIBLE_ROWS = 8;

export function ModulePicker({ modules = [], rangeLabel, onPick }) {
  return (
    <section className="opx opx-picker" aria-labelledby="ops-picker-title">
      <header>
        <h3 id="ops-picker-title">Choose a module to review</h3>
        <p>Opens with the dates you picked: {rangeLabel}. You can change them on the next screen.</p>
      </header>
      <div className="opx-picker__grid">
        {modules.map((mod) => {
          const Icon = MODULE_ICONS[mod.id] || LayoutGrid;
          return (
            <button key={mod.id} type="button" onClick={() => onPick(mod.id)}>
              <span className="opx-picker__icon"><Icon size={18} aria-hidden="true" /></span>
              <span>{mod.label}</span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </section>
  );
}

function breakdownBlocks(summary = {}) {
  return Object.entries(summary)
    .filter(([, value]) => value && typeof value === 'object' && !Array.isArray(value))
    .map(([key, value]) => ({
      title: key
        .replace(/^by/, '')
        .replace(/([A-Z])/g, ' $1')
        .trim()
        .replace(/^./, (c) => c.toUpperCase()),
      entries: Object.entries(value).sort((a, b) => b[1] - a[1]),
    }));
}

function BreakdownPanel({ title, subtitle, entries }) {
  const [all, setAll] = useState(false);
  const rows = all ? entries : entries.slice(0, VISIBLE_ROWS);
  return (
    <Panel
      title={title}
      subtitle={subtitle}
      className="is-half"
      action={entries.length > VISIBLE_ROWS ? (
        <button type="button" className="opx-text-btn" onClick={() => setAll((v) => !v)}>
          {all ? 'Show fewer' : `Show all ${entries.length}`}
        </button>
      ) : null}
    >
      {entries.length ? (
        <BarBreakdown rows={rows.map(([label, count]) => ({ key: label, label, size: count, value: formatQty(count) }))} />
      ) : <p className="opx-empty">Nothing recorded in these dates.</p>}
    </Panel>
  );
}

export function ReviewResults({ data, rangeLabel, loading }) {
  const columns = data.columns || [];
  const rows = data.rows || [];
  const shown = `Showing ${formatQty(rows.length)}${data.truncated ? ` of ${formatQty(data.total)}` : ''}`;
  return (
    <div className={`opx opx-content${loading ? ' is-refreshing' : ''}`} aria-busy={loading}>
      <div className="opx-grid">
        {breakdownBlocks(data.summary).map((block) => (
          <BreakdownPanel key={block.title} {...block} subtitle={`${data.moduleLabel} · ${rangeLabel}`} />
        ))}
        <Panel
          title={`${data.moduleLabel} records`}
          subtitle={data.dateFieldLabel ? `${shown}, sorted by ${data.dateFieldLabel}` : shown}
        >
          {rows.length ? (
            <div className="opx-table-wrap opx-table-wrap--records">
              <table className="opx-table">
                <thead>
                  <tr>{columns.map((col) => <th key={col.key} scope="col">{col.label}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      {columns.map((col) => <td key={col.key}>{row[col.key] ?? '-'}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="opx-empty">No records found for this module in the selected dates.</p>}
        </Panel>
      </div>
      {data.linkTo ? <Link className="opx-text-btn" to={data.linkTo}>Open {data.moduleLabel}</Link> : null}
    </div>
  );
}
