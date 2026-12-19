import { useEffect, useMemo, useState, useCallback } from 'react';
import { Mail, Pencil, Trash2 } from 'lucide-react';
import FeedbackBanner from '../../components/ui/FeedbackBanner.jsx';
import { Link } from 'react-router-dom';
import { api } from '../../shared/api.js';
import { invalidateContactsCaches } from '../../shared/contactsApi.js';
import { useDebouncedValue } from '../../shared/useDebouncedValue.js';
import { cleanPhone } from '../../shared/validation.js';
import { MODULE } from '../../shared/labels.js';
import { useAuth } from '../../shared/auth.jsx';
import MasterExcelToolbar from '../../components/masters/MasterExcelToolbar.jsx';
import MasterFilterShell from '../../components/masters/MasterFilterShell.jsx';
import MasterSearchField from '../../components/masters/MasterSearchField.jsx';
import ContactDeleteFlow from './ContactDeleteFlow.jsx';
import DeletedContactsDialog from './DeletedContactsDialog.jsx';
import { masterExcelFor } from '../masters/masterExcelConfig.js';
import PageShell from '../../components/ui/PageShell.jsx';
import DataTable, { CellStatus, CellText } from '../../components/ui/DataTable.jsx';
import ComposeContactEmailDialog from '../notifications/ComposeContactEmailDialog.jsx';
import QieIndicator from './QieIndicator.jsx';
import QieReportDialog from './QieReportDialog.jsx';
import { isServiceProviderContact } from './contactPicklists.js';
import ContactDirectoryDrawer from './ContactDirectoryDrawer.jsx';

const CATEGORY_TABS = [
  { id: '', label: 'All Contacts' },
  { id: 'Healthcare Worker', label: 'Healthcare Workers', tone: 'tone-ok' },
  { id: 'Resource', label: 'Resources', tone: 'tone-info' },
  { id: 'Client', label: 'Clients', tone: 'tone-medical' },
];

const CATEGORY_TONE = { 'Healthcare Worker': 'ok', Resource: 'info', Client: 'medical', Vendor: 'warn' };

/** Older contacts have no category: work it out from the resource type. */
function categoryOf({ contactCategory, resourceType }) {
  if (contactCategory) return contactCategory;
  if (['Vendor', 'Supplier'].includes(resourceType)) return 'Vendor';
  if (resourceType === 'Client') return 'Client';
  return resourceType ? 'Resource' : '';
}

export default function ContactDirectoryPage({ embedded = false } = {}) {
  const { can, canDelete } = useAuth();
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q, 300);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [error, setError] = useState('');
  const [importMsg, setImportMsg] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerContact, setDrawerContact] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletedOpen, setDeletedOpen] = useState(false);
  const excelConfig = masterExcelFor('contacts');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [listMeta, setListMeta] = useState({ page: 1, limit: 25, total: 0, pages: 0 });
  const [listLoading, setListLoading] = useState(false);
  const [qieReportId, setQieReportId] = useState('');
  const [mailTarget, setMailTarget] = useState(null);
  const [mailMsg, setMailMsg] = useState('');

  const staffCountByProvider = useMemo(() => {
    const counts = {};
    for (const row of rows) {
      if (row.serviceProviderContactId) {
        const id = String(row.serviceProviderContactId);
        counts[id] = (counts[id] || 0) + 1;
      }
    }
    return counts;
  }, [rows]);

  const load = useCallback(() => {
    setListLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (debouncedQ.trim()) params.set('q', debouncedQ.trim());
    if (categoryFilter) params.set('contactCategory', categoryFilter);
    return api(`/contacts?${params}`)
      .then((r) => {
        setRows(r.data || []);
        setListMeta(r.meta || { page, limit, total: 0, pages: 0 });
      })
      .catch((e) => setError(e.message))
      .finally(() => setListLoading(false));
  }, [page, limit, debouncedQ, categoryFilter]);

  const canWriteContacts = can('agreements:write');
  const canDeleteContacts = canDelete();

  const requestDeleteContact = (contact) => {
    if (!canDeleteContacts || !contact?._id) return;
    setDeleteTarget(contact);
  };

  const handleContactDeleted = async (deleted) => {
    invalidateContactsCaches();
    setDeleteTarget(null);
    setError('');
    if (
      drawerOpen
      && drawerContact?._id
      && String(drawerContact._id) === String(deleted?._id)
    ) {
      setDrawerOpen(false);
      setDrawerContact(null);
    }
    await load();
  };

  useEffect(() => {
    setPage(1);
  }, [debouncedQ, categoryFilter]);

  useEffect(() => {
      load();
  }, [load]);

  const startCreate = () => {
    setDrawerContact(null);
    setDrawerOpen(true);
  };

  const startEdit = (c) => {
    setDrawerContact(c);
    setDrawerOpen(true);
  };

  const closeContactDrawer = () => {
    setDrawerOpen(false);
    setDrawerContact(null);
  };

  const editingId = drawerOpen && drawerContact?._id ? drawerContact._id : null;

  const filtered = Boolean(q || categoryFilter);
  const clearFilters = () => {
    setQ('');
    setCategoryFilter('');
    setPage(1);
  };

  const columns = [
    {
      key: 'name',
      label: 'Contact Name',
      width: '22%',
      render: (c) => (
        <div className="cell-with-action">
          <CellText strong sub={c.profession}>
            {c.name}
          </CellText>
          <QieIndicator
            url={c.educationalQualificationUrl}
            summary={c.educationalQie}
            tyloCertified={Boolean(c.tyloCertified)}
            onOpen={setQieReportId}
          />
        </div>
      ),
    },
    {
      key: 'category',
      label: 'Category',
      width: '14%',
      render: (c) => {
        const category = categoryOf(c);
        return category ? <CellStatus tone={CATEGORY_TONE[category]}>{category}</CellStatus> : '-';
      },
    },
    {
      key: 'type',
      label: 'Resource Type',
      render: (c) => (
        <CellText>{['Resource', 'Healthcare Worker'].includes(categoryOf(c)) ? c.resourceType : ''}</CellText>
      ),
    },
    {
      key: 'provider',
      label: 'Service Provider',
      render: (c) => {
        if (c.serviceProviderName) return <CellText>{c.serviceProviderName}</CellText>;
        if (!isServiceProviderContact(c)) return '-';
        const staff = (c.providerEmployees || []).length + (staffCountByProvider[String(c._id)] || 0);
        return <CellStatus tone="ok">{staff} staff</CellStatus>;
      },
    },
    {
      key: 'contact',
      label: 'Contact Details',
      width: '20%',
      render: (c) => {
        const phone = c.contact || c.mobile ? cleanPhone(c.contact || c.mobile) : '';
        const email = c.email || '';
        return (
          <div className="cell-with-action">
            <CellText sub={phone ? email : ''}>{phone || email}</CellText>
            {c.email && canWriteContacts ? (
              <button
                type="button"
                className="row-action"
                onClick={() =>
                  setMailTarget({
                    email: c.email,
                    name: c.name || '',
                    contactId: c._id,
                    source: 'contact-directory',
                  })
                }
                title={`Email ${c.name || c.email}`}
                aria-label={`Email ${c.name || c.email}`}
              >
                <Mail size={16} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'location',
      label: 'Location',
      width: '13%',
      render: (c) => {
        const city = c.city || c.district;
        return <CellText sub={city ? c.state : ''}>{city || c.state}</CellText>;
      },
    },
  ];

  return (
    <PageShell
      hideChrome={embedded}
      breadcrumbs={
        embedded
          ? []
          : [
              { to: '/', label: MODULE.HOME },
              { to: '/master-one', label: MODULE.MASTER_DATA },
              { label: MODULE.CONTACT_DIRECTORY },
            ]
      }
      title={embedded ? undefined : MODULE.CONTACT_DIRECTORY}
      description={undefined}
      actions={
        embedded || !can('agreements:write') ? null : (
          <Link className="btn" to="/document-one/new">
            + New document
          </Link>
        )
      }
      kpis={embedded ? [] : [{ label: 'Total Contacts', value: listMeta.total || rows.length }]}
    >
      {error && (
        <FeedbackBanner variant="error">{error}</FeedbackBanner>
      )}
      {importMsg && (
        <FeedbackBanner variant="info">{importMsg}</FeedbackBanner>
      )}
      {mailMsg && (
        <FeedbackBanner variant="success">{mailMsg}</FeedbackBanner>
      )}
      <div className={`cd-workspace${embedded ? ' cd-workspace--embedded' : ''}`}>
      <MasterFilterShell
          className="cd-filter-shell"
        actions={
            <div className="cd-top-actions">
            {canDeleteContacts ? (
              <button
                className="btn secondary btn-compact"
                type="button"
                onClick={() => setDeletedOpen(true)}
                title="Super Admin: view and restore deleted contacts"
              >
                Deleted contacts
              </button>
            ) : null}
            {excelConfig ? (
              <MasterExcelToolbar
                {...excelConfig}
                canImport={canWriteContacts}
                onImportComplete={(data) => {
                  setImportMsg(
                    `Imported: ${data.created} created · ${data.updated} updated · ${data.errorRows} errors`
                  );
                  invalidateContactsCaches();
                  load();
                }}
                onError={(message) => setError(message)}
                compact
              />
            ) : null}
            <button
              className="btn secondary btn-compact"
              type="button"
              onClick={() => {
                setPage(1);
                load();
              }}
                title="Refresh contacts"
            >
              Refresh
            </button>
              {canWriteContacts && (
                <button
                  type="button"
                  className="btn btn-compact cd-add-btn"
                  onClick={startCreate}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                  <span>Add contact</span>
                </button>
              )}
            </div>
          }
        >
          <div className="cd-filter-row">
            <div className="cd-category-tabs" role="tablist" aria-label="Filter contacts by category">
              {CATEGORY_TABS.map((tab) => {
                const isActive = categoryFilter === tab.id;
                return (
                  <button
                    key={tab.id || 'all'}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`cd-cat-tab${isActive ? ' is-active' : ''}`}
                    onClick={() => {
                      setCategoryFilter(tab.id);
                      setPage(1);
                    }}
                  >
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
        <MasterSearchField
          value={q}
          onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setPage(1);
                  load();
                }
              }}
              placeholder="Search by name, number, email, or provider…"
              aria-label="Search contacts by name, number, or email"
            />
          </div>
      </MasterFilterShell>

        <DataTable
          label="Contacts"
          columns={columns}
          rows={rows}
          loading={listLoading}
          minWidth={1000}
          rowName={(c) => c.name}
          isCurrent={(c) => editingId === c._id}
          actions={
            canWriteContacts || canDeleteContacts
              ? (c) => [
                  canWriteContacts && { label: 'Edit', icon: Pencil, onClick: () => startEdit(c) },
                  canDeleteContacts && {
                    label: 'Delete',
                    icon: Trash2,
                    danger: true,
                    onClick: () => requestDeleteContact(c),
                  },
                ]
              : undefined
          }
          empty={{
            title: filtered ? 'No matching contacts found' : 'No contacts in directory',
            description: filtered
              ? 'Try adjusting your search query or switching category tabs.'
              : 'Get started by adding a new contact or importing records via Excel.',
            action: canWriteContacts ? (
              <button
                type="button"
                className={`btn btn-compact${filtered ? ' secondary' : ''}`}
                onClick={filtered ? clearFilters : startCreate}
              >
                {filtered ? 'Clear filters' : '+ Add contact'}
              </button>
            ) : null,
          }}
          pagination={{
            page: listMeta.page || page,
            limit,
            total: listMeta.total || 0,
            pages: listMeta.pages || 0,
            onPageChange: setPage,
            onLimitChange: (n) => {
              setLimit(n);
              setPage(1);
            },
          }}
        />

        <ContactDirectoryDrawer
          open={drawerOpen}
          onClose={closeContactDrawer}
          contact={drawerContact}
          defaultCategory={categoryFilter}
          canWrite={canWriteContacts}
          onReload={load}
                    />
                  </div>
      {deleteTarget ? (
        <ContactDeleteFlow
          contact={deleteTarget}
          onCancel={() => setDeleteTarget(null)}
          onDeleted={handleContactDeleted}
        />
      ) : null}
      {canDeleteContacts ? (
        <DeletedContactsDialog
          open={deletedOpen}
          onClose={() => setDeletedOpen(false)}
          onRestored={() => {
            invalidateContactsCaches();
            load();
          }}
        />
      ) : null}
      <QieReportDialog
        open={Boolean(qieReportId)}
        verificationId={qieReportId}
        canReview={canWriteContacts}
        onClose={() => setQieReportId('')}
        onUpdated={() => {
          load();
        }}
      />
      <ComposeContactEmailDialog
        open={Boolean(mailTarget)}
        recipient={mailTarget}
        onClose={() => setMailTarget(null)}
        onSent={(data) => {
          const sent = data?.queue?.sent;
          setMailMsg(
            sent > 0
              ? `Email sent to ${data.to || mailTarget?.email || 'contact'}.`
              : `Email queued for ${data?.to || mailTarget?.email || 'contact'}. Check Email Centre Activity if it does not arrive.`
          );
        }}
      />
    </PageShell>
  );
}
