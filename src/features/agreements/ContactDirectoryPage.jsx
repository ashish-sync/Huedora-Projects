import { Suspense, lazy, useEffect, useState, useCallback } from 'react';
import { Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import FeedbackBanner from '../../components/ui/FeedbackBanner.jsx';
import { Link } from 'react-router-dom';
import { api } from '../../shared/api.js';
import { invalidateContactsCaches } from '../../shared/contactsApi.js';
import { useDebouncedValue } from '../../shared/useDebouncedValue.js';
import { formatDate } from '../../shared/dateFormat.js';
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
import { WA_PERMS } from '../whatsapp/whatsappUtils.js';
import ContactLines from './ContactLines.jsx';
import QieIndicator from './QieIndicator.jsx';
import QieReportDialog from './QieReportDialog.jsx';
import ContactDirectoryDrawer from './ContactDirectoryDrawer.jsx';
import ProviderWorkerDrawer from './ProviderWorkerDrawer.jsx';
import HeldEmailNotice from '../notifications/HeldEmailNotice.jsx';

const MessageContactDialog = lazy(() => import('../whatsapp/components/MessageContactDialog.jsx'));

const PROVIDERS_TAB = 'providers';

const CATEGORY_TABS = [
  { id: '', label: 'All Contacts' },
  { id: 'Healthcare Worker', label: 'Healthcare Workers', tone: 'tone-ok' },
  { id: PROVIDERS_TAB, label: 'Service Providers' },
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
  const [heldEmail, setHeldEmail] = useState(null);
  /** Who the open WhatsApp message box is for. */
  const [whatsappTarget, setWhatsappTarget] = useState(null);

  /** Set to see only the people who work through one provider. */
  const [providerFilter, setProviderFilter] = useState(null);
  /** The provider's worker being edited, or {} with an optional provider for a new one. */
  const [workerPanel, setWorkerPanel] = useState(null);

  const showPeopleOf = (id, name) => {
    setProviderFilter({ id: String(id), name });
    setCategoryFilter('');
    setQ('');
    setPage(1);
  };

  const load = useCallback(() => {
    setListLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (debouncedQ.trim()) params.set('q', debouncedQ.trim());
    if (categoryFilter === PROVIDERS_TAB) params.set('providers', '1');
    else if (categoryFilter) params.set('contactCategory', categoryFilter);
    if (providerFilter) params.set('providerId', providerFilter.id);
    return api(`/contacts/directory?${params}`)
      .then((r) => {
        setRows(r.data || []);
        setListMeta(r.meta || { page, limit, total: 0, pages: 0 });
      })
      .catch((e) => setError(e.message))
      .finally(() => setListLoading(false));
  }, [page, limit, debouncedQ, categoryFilter, providerFilter]);

  const canWriteContacts = can('masters:people:write');
  const canDeleteContacts = canDelete();
  const canWhatsApp = can(WA_PERMS.SEND);

  const emailContact = (c) => setMailTarget({
    email: c.email, name: c.name || '', contactId: c._id, source: 'contact-directory',
  });
  // People under a provider have no contact record of their own: they are reached by number.
  const whatsappContact = (c, phone) => setWhatsappTarget(
    c.rowType === 'worker' ? { phone, name: c.name } : { contactId: c._id, name: c.name, phoneMasked: phone },
  );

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
  }, [debouncedQ, categoryFilter, providerFilter]);

  useEffect(() => {
      load();
  }, [load]);

  const startCreate = () => {
    if (providerFilter) {
      setWorkerPanel({ providerId: providerFilter.id });
      return;
    }
    setDrawerContact(null);
    setDrawerOpen(true);
  };

  const startEdit = (c) => {
    if (c.rowType === 'worker') {
      setWorkerPanel({ worker: c });
      return;
    }
    setDrawerContact(c);
    setDrawerOpen(true);
  };

  const closeContactDrawer = () => {
    setDrawerOpen(false);
    setDrawerContact(null);
  };

  const editingId = workerPanel?.worker?._id || (drawerOpen && drawerContact?._id ? drawerContact._id : null);

  const filtered = Boolean(q || categoryFilter || providerFilter);
  const clearFilters = () => {
    setQ('');
    setCategoryFilter('');
    setProviderFilter(null);
    setPage(1);
  };

  const onProvidersTab = categoryFilter === PROVIDERS_TAB;
  const peopleCount = (c) => `${c.staffCount} ${c.staffCount === 1 ? 'person' : 'people'}`;

  const columns = [
    {
      key: 'name',
      label: 'Contact Name',
      width: '22%',
      render: (c) => (
        <div className="cell-with-action">
          <CellText strong sub={c.rowType === 'provider' ? !onProvidersTab && peopleCount(c) : c.profession}>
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
      width: '13%',
      render: (c) => {
        if (c.rowType === 'provider') return <CellStatus tone="info">Service Provider</CellStatus>;
        const category = categoryOf(c);
        return category ? <CellStatus tone={CATEGORY_TONE[category]}>{category}</CellStatus> : '-';
      },
    },
    {
      key: 'provider',
      label: onProvidersTab ? 'People' : 'Association',
      width: '16%',
      render: (c) => {
        const isProvider = c.rowType === 'provider';
        // A provider is not under anyone: its people are counted on its own tab.
        if (isProvider && !onProvidersTab) return '-';
        if (!isProvider && !c.serviceProviderName) {
          // Same words as the form: Individual, Full-Time… or, below, the provider they work through.
          return <CellText>{['Resource', 'Healthcare Worker'].includes(categoryOf(c)) ? c.resourceType : ''}</CellText>;
        }
        const name = isProvider ? c.name : c.serviceProviderName;
        const label = `Show everyone associated with ${name}`;
        return (
          <button
            type="button"
            className="inv-link cd-provider-link"
            title={label}
            aria-label={label}
            onClick={(e) => {
              e.stopPropagation();
              showPeopleOf(isProvider ? c._id : c.serviceProviderContactId, name);
            }}
          >
            {isProvider ? peopleCount(c) : name}
          </button>
        );
      },
    },
    {
      key: 'contact',
      label: 'Contact Details',
      width: '18%',
      render: (c) => (
        <ContactLines
          contact={c}
          onWhatsApp={canWhatsApp ? whatsappContact : undefined}
          onEmail={canWriteContacts ? emailContact : undefined}
        />
      ),
    },
    {
      key: 'location',
      label: 'Location',
      width: '12%',
      render: (c) => {
        const city = c.city || c.district;
        return <CellText sub={city ? c.state : ''}>{city || c.state}</CellText>;
      },
    },
    {
      key: 'added',
      label: 'Added On',
      width: '10%',
      nowrap: true,
      render: (c) => formatDate(c.createdAt) || '-',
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
        embedded || !canWriteContacts ? null : (
          <Link className="btn" to="/document-one/new">
            <Plus size={16} aria-hidden="true" />
            New document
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
      <HeldEmailNotice email={heldEmail} />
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
                  <Plus size={16} aria-hidden="true" />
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
                      setProviderFilter(null);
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
              placeholder="Search contacts…"
              aria-label="Search contacts by name, number, email or service provider"
            />
          </div>
      </MasterFilterShell>
      {providerFilter ? (
        <div className="cd-provider-chip" role="status">
          <Users size={16} aria-hidden="true" />
          <span>Associated with <strong>{providerFilter.name}</strong></span>
          <button type="button" className="row-action" onClick={clearFilters} aria-label="Show all contacts" title="Show all contacts">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}

        <DataTable
          label="Contacts"
          columns={columns}
          rows={rows}
          loading={listLoading}
          minWidth={1000}
          rowName={(c) => c.name}
          onRowClick={canWriteContacts ? startEdit : undefined}
          isCurrent={(c) => editingId === c._id}
          actionsMenu
          actions={
            canWriteContacts || canDeleteContacts
              ? (c) => [
                  canWriteContacts && { label: 'Edit', icon: Pencil, onClick: () => startEdit(c) },
                  c.rowType === 'provider' && { label: 'Show people', icon: Users, onClick: () => showPeopleOf(c._id, c.name) },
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
                {filtered ? 'Clear filters' : <><Plus size={16} aria-hidden="true" /> Add contact</>}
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
          defaultCategory={categoryFilter === PROVIDERS_TAB ? 'Healthcare Worker' : categoryFilter}
          onAddThroughProvider={() => {
            closeContactDrawer();
            setWorkerPanel({});
          }}
          onShowWorkers={(provider) => {
            closeContactDrawer();
            showPeopleOf(provider._id, provider.name);
          }}
          canWrite={canWriteContacts}
          onReload={load}
                    />
                  </div>
      <ProviderWorkerDrawer
        open={Boolean(workerPanel) && canWriteContacts}
        worker={workerPanel?.worker || null}
        providerId={workerPanel?.providerId || ''}
        onClose={() => setWorkerPanel(null)}
        onSaved={load}
        onOpenQieReport={setQieReportId}
      />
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
      {whatsappTarget ? (
        <Suspense fallback={null}>
          <MessageContactDialog
            recipient={whatsappTarget}
            onClose={() => setWhatsappTarget(null)}
            onSent={() => {
              setMailMsg(`WhatsApp message to ${whatsappTarget.name} is on its way.`);
              setWhatsappTarget(null);
            }}
          />
        </Suspense>
      ) : null}
      <ComposeContactEmailDialog
        open={Boolean(mailTarget)}
        recipient={mailTarget}
        onClose={() => setMailTarget(null)}
        onSent={(data) => {
          setHeldEmail(data?.heldUntil ? data : null);
          if (data?.heldUntil) {
            setMailMsg('');
            return;
          }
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
