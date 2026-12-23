import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import '../zenCampBrief.css';
import { clientMasterListPath } from '../../camps/clientMasterPaths.js';
import { CAMP_PATH, FINANCE_PATH, MODULE_PATH, assetOneDetailPath } from '../../../shared/moduleRoutes.js';

/** Digits only, keeping a leading +, for tel: links. */
function telHref(number) {
  const cleaned = String(number || '').replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : '';
}

function ClientContactsCard({ card }) {
  const items = Array.isArray(card.items) ? card.items : [];
  return (
    <div className="zen-card" role="group" aria-label="Client contact details">
      <ul className="zen-card__list">
        {items.map((item, i) => (
          <li key={`${item.clientName}-${item.spocNumber}-${i}`} className="zen-card__row">
            <p className="zen-card__title">
              {item.clientName || 'Client'}
              {item.programName ? <span className="zen-card__sub"> · {item.programName}</span> : null}
            </p>
            <dl className="zen-card__fields">
              {item.spocName ? (
                <>
                  <dt>SPOC</dt>
                  <dd>{item.spocName}</dd>
                </>
              ) : null}
              {item.spocNumber ? (
                <>
                  <dt>Number</dt>
                  <dd>
                    <a href={telHref(item.spocNumber)}>{item.spocNumber}</a>
                  </dd>
                </>
              ) : null}
              {item.spocEmail ? (
                <>
                  <dt>Email</dt>
                  <dd>
                    <a href={`mailto:${item.spocEmail}`}>{item.spocEmail}</a>
                  </dd>
                </>
              ) : null}
            </dl>
          </li>
        ))}
      </ul>
      {card.more > 0 ? <p className="zen-card__more">{card.more} more not shown.</p> : null}
      <Link className="zen-card__link" to={clientMasterListPath({ search: card.query })}>
        Open in Master One <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </div>
  );
}

function Field({ label, value, children }) {
  if (!value) return null;
  return (
    <>
      <dt>{label}</dt>
      <dd>{children || value}</dd>
    </>
  );
}

function AssetsCard({ card }) {
  const items = Array.isArray(card.items) ? card.items : [];
  return (
    <div className="zen-card" role="group" aria-label="Asset details">
      <ul className="zen-card__list">
        {items.map((a, i) => (
          <li key={a.id || `${a.serialNumber}-${i}`} className="zen-card__row">
            <p className="zen-card__title">
              {a.name || 'Asset'}
              {a.serialNumber ? <span className="zen-card__sub"> · {a.serialNumber}</span> : null}
            </p>
            <dl className="zen-card__fields">
              <Field label="Status" value={a.status} />
              <Field label="Asset Status" value={a.assetStatus} />
              <Field label="Custody" value={a.custody} />
              <Field label="Custodian" value={a.custodianName} />
              <Field label="City" value={a.city} />
              <Field label="Tag" value={a.assetTag} />
            </dl>
            {a.id ? (
              <Link className="zen-card__link" to={assetOneDetailPath(a.id)}>
                Open in Asset One <ArrowRight size={14} aria-hidden="true" />
              </Link>
            ) : null}
          </li>
        ))}
      </ul>
      {card.more > 0 ? <p className="zen-card__more">More matches not shown.</p> : null}
      {items.length > 1 ? (
        <Link className="zen-card__link" to={MODULE_PATH.ASSET_ONE}>
          Search all assets <ArrowRight size={14} aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}

const COMMERCIAL_PATHS = {
  client_invoice: FINANCE_PATH.INVOICE,
  bill_of_supply: FINANCE_PATH.BILL_OF_SUPPLY,
  proforma: FINANCE_PATH.PROFORMA,
  purchase_order: FINANCE_PATH.PURCHASE_ORDER,
  credit_note: FINANCE_PATH.CREDIT_NOTE,
  debit_note: FINANCE_PATH.DEBIT_NOTE,
  delivery_challan: FINANCE_PATH.DELIVERY_CHALLAN,
  quotation: FINANCE_PATH.QUOTATION,
};

/** Where to open a finance record (the builder opens issued documents read-only by its own rules). */
export function financeItemPath(item) {
  if (item.docType === 'vendor_bill') return FINANCE_PATH.VENDOR_BILLS;
  if (item.docType === 'camp_payout') return FINANCE_PATH.PAYOUTS;
  const base = COMMERCIAL_PATHS[item.docType];
  if (base && item.id) return `${base}/${item.id}`;
  return FINANCE_PATH.ROOT;
}

function FinanceDocsCard({ card }) {
  const items = Array.isArray(card.items) ? card.items : [];
  return (
    <div className="zen-card" role="group" aria-label="Finance details">
      <ul className="zen-card__list">
        {items.map((d, i) => (
          <li key={d.id || `${d.number}-${i}`} className="zen-card__row">
            <p className="zen-card__title">
              {d.typeLabel} {d.number}
              {d.party ? <span className="zen-card__sub"> · {d.party}</span> : null}
            </p>
            <dl className="zen-card__fields">
              <Field label="Status" value={d.status} />
              <Field label="Payment" value={d.paymentStatus} />
              <Field label="Total" value={d.total} />
              <Field label="Paid" value={d.paid} />
              <Field label="Date" value={d.date} />
              <Field label="Due" value={d.dueDate} />
            </dl>
            <Link className="zen-card__link" to={financeItemPath(d)}>
              Open in Finance One <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      {card.more > 0 ? <p className="zen-card__more">{card.more} more not shown.</p> : null}
    </div>
  );
}

function CampsCard({ card }) {
  const items = Array.isArray(card.items) ? card.items : [];
  return (
    <div className="zen-card" role="group" aria-label="Camp details">
      <ul className="zen-card__list">
        {items.map((c, i) => (
          <li key={c.id || `${c.campId}-${i}`} className="zen-card__row">
            <p className="zen-card__title">
              Camp {c.campId}
              {c.client ? <span className="zen-card__sub"> · {c.client}</span> : null}
            </p>
            <dl className="zen-card__fields">
              <Field label="Stage" value={c.stage && c.status ? `${c.stage} · ${c.status}` : c.stage} />
              <Field label="Programme" value={c.program} />
              <Field label="Date" value={c.date} />
              <Field label="Time" value={c.time} />
              <Field label="City" value={c.city} />
              <Field label="HCW" value={c.hcwName} />
              <Field label="Payout" value={c.payout} />
            </dl>
            <Link
              className="zen-card__link"
              to={`${CAMP_PATH.MANAGE}?findCampId=${encodeURIComponent(c.campId)}`}
            >
              Open in Camp One <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      {card.more > 0 ? <p className="zen-card__more">More matches not shown.</p> : null}
    </div>
  );
}

function ClientProgramsCard({ card }) {
  const items = Array.isArray(card.items) ? card.items : [];
  return (
    <div className="zen-card" role="group" aria-label="Client programmes">
      <ul className="zen-card__list">
        {items.map((p, i) => (
          <li key={p.id || i} className="zen-card__row">
            <p className="zen-card__title">
              {p.programName || p.campName || 'Programme'}
              {p.clientName ? <span className="zen-card__sub"> · {p.clientName}</span> : null}
            </p>
            <dl className="zen-card__fields">
              <Field label="Camp" value={p.campName && p.campName !== p.programName ? p.campName : ''} />
              <Field label="Type" value={p.campType} />
              <Field label="PO total" value={p.poTotal} />
              <Field label="Billed" value={p.poBilled} />
              <Field label="Balance" value={p.poBalance} />
            </dl>
          </li>
        ))}
      </ul>
      {card.more > 0 ? <p className="zen-card__more">{card.more} more not shown.</p> : null}
      <Link className="zen-card__link" to={clientMasterListPath({ search: card.query })}>
        Open in Master One <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </div>
  );
}

/** Only in-app paths are linked, so a card can never send anyone to another site. */
function isAppPath(to) {
  return typeof to === 'string' && /^\/(?![/\\])/.test(to);
}

const BADGE_TONES = new Set(['danger', 'warning', 'success', 'info', 'plain']);

/** Generic list of records: requests, notifications, stock, documents, devices, client summary. */
function RecordsCard({ card }) {
  const items = Array.isArray(card.items) ? card.items : [];
  return (
    <div className="zen-card" role="group" aria-label={card.label || 'Details'}>
      <ul className="zen-card__list">
        {items.map((item, i) => (
          <li key={item.id || i} className="zen-card__row">
            <p className="zen-card__title">
              {item.badge?.text ? <span className={`zen-badge zen-tone--${BADGE_TONES.has(item.badge.tone) ? item.badge.tone : 'plain'}`}>{item.badge.text}</span> : null}
              {isAppPath(item.to) ? <Link to={item.to}>{item.title}</Link> : item.title}
              {item.sub ? <span className="zen-card__sub"> · {item.sub}</span> : null}
            </p>
            <dl className="zen-card__fields">
              {(Array.isArray(item.fields) ? item.fields : []).map((f) => (
                <Field key={f.label} label={f.label} value={f.value} />
              ))}
            </dl>
          </li>
        ))}
      </ul>
      {card.more > 0 ? <p className="zen-card__more">{card.more} more not shown.</p> : null}
      {isAppPath(card.link?.to) ? (
        <Link className="zen-card__link" to={card.link.to}>
          {card.link.label} <ArrowRight size={14} aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}

/** Read-only result cards that the server attaches to a Zen answer. View only: no actions. */
export default function ZenDataCard({ card }) {
  if (!card || typeof card !== 'object') return null;
  if (card.kind === 'client_contacts') return <ClientContactsCard card={card} />;
  if (card.kind === 'assets') return <AssetsCard card={card} />;
  if (card.kind === 'finance_docs') return <FinanceDocsCard card={card} />;
  if (card.kind === 'camps') return <CampsCard card={card} />;
  if (card.kind === 'client_programs') return <ClientProgramsCard card={card} />;
  if (card.kind === 'records') return <RecordsCard card={card} />;
  return null;
}
