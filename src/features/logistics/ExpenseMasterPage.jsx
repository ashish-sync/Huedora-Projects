import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { FeedbackAlerts } from '../../components/ui/FeedbackBanner.jsx';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import Button from '../../components/ui/Button.jsx';
import DataTable, { CellActive, CellText } from '../../components/ui/DataTable.jsx';
import FormShell from '../../components/ui/FormShell.jsx';
import { FormGrid } from '../../components/ui/FormLayout.jsx';
import MasterExcelToolbar from '../../components/masters/MasterExcelToolbar.jsx';
import DeleteConfirmDialog, { deletionReasonBody } from '../../components/ui/DeleteConfirmDialog.jsx';
import MasterSearchField from '../../components/masters/MasterSearchField.jsx';
import { api } from '../../shared/api.js';
import { useAuth } from '../../shared/auth.jsx';
import { masterExcelFor } from '../masters/masterExcelConfig.js';

const TABS = [
  { id: 'categories', label: 'Categories' },
  { id: 'subcategories', label: 'Sub Categories' },
];

const emptyCategoryForm = { code: '', name: '' };
const emptySubForm = { categoryId: '', name: '' };

export default function ExpenseMasterPage() {
  const { can } = useAuth();
  const canWrite = can('logistics:master') || can('logistics:write') || can('*');
  const excelConfig = masterExcelFor('expense-categories');

  const [tab, setTab] = useState('categories');
  const [categories, setCategories] = useState([]);
  const [subCategories, setSubCategories] = useState([]);
  const [q, setQ] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [categoryForm, setCategoryForm] = useState(emptyCategoryForm);
  const [subForm, setSubForm] = useState(emptySubForm);
  const [editingCategoryId, setEditingCategoryId] = useState('');
  const [editingSubId, setEditingSubId] = useState('');
  const [removeRowTarget, setRemoveRowTarget] = useState(null);

  const subCountByCategory = useMemo(() => {
    const map = new Map();
    for (const row of subCategories) {
      const key = String(row.categoryId || '');
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [subCategories]);

  const loadAll = useCallback(async () => {
    setError('');
    try {
      const [catRes, subRes] = await Promise.all([
        api('/logistics/expense-categories?limit=500'),
        api('/logistics/expense-subcategories?limit=1000'),
      ]);
      setCategories(catRes.data || []);
      setSubCategories(subRes.data || []);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const term = q.trim().toLowerCase();

  const filteredCategories = useMemo(() => {
    if (!term) return categories;
    return categories.filter((row) =>
      [row.code, row.name].some((v) => String(v || '').toLowerCase().includes(term))
    );
  }, [categories, term]);

  const filteredSubs = useMemo(() => {
    return subCategories.filter((row) => {
      if (categoryFilter && String(row.categoryId) !== String(categoryFilter)) return false;
      if (!term) return true;
      return [row.categoryName, row.name].some((v) => String(v || '').toLowerCase().includes(term));
    });
  }, [subCategories, categoryFilter, term]);

  const resetForms = () => {
    setCategoryForm(emptyCategoryForm);
    setSubForm(emptySubForm);
    setEditingCategoryId('');
    setEditingSubId('');
    setDrawerOpen(false);
  };

  const openCreate = () => {
    setCategoryForm(emptyCategoryForm);
    setSubForm(emptySubForm);
    setEditingCategoryId('');
    setEditingSubId('');
    setError('');
    setMsg('');
    setDrawerOpen(true);
  };

  const saveCategory = async (e) => {
    e.preventDefault();
    if (!canWrite) return;
    setBusy(true);
    setError('');
    setMsg('');
    try {
      const body = { code: categoryForm.code.trim().toUpperCase(), name: categoryForm.name.trim() };
      if (editingCategoryId) {
        await api(`/logistics/expense-categories/${editingCategoryId}`, { method: 'PUT', body });
        setMsg('Category updated.');
      } else {
        await api('/logistics/expense-categories', { method: 'POST', body });
        setMsg('Category added.');
      }
      resetForms();
      loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const saveSub = async (e) => {
    e.preventDefault();
    if (!canWrite) return;
    const cat = categories.find((c) => String(c._id) === String(subForm.categoryId));
    if (!cat) {
      setError('Select an expense category.');
      return;
    }
    setBusy(true);
    setError('');
    setMsg('');
    try {
      const body = {
        categoryId: subForm.categoryId,
        categoryName: cat.name,
        name: subForm.name.trim(),
      };
      if (editingSubId) {
        await api(`/logistics/expense-subcategories/${editingSubId}`, { method: 'PUT', body });
        setMsg('Sub category updated.');
      } else {
        await api('/logistics/expense-subcategories', { method: 'POST', body });
        setMsg('Sub category added.');
      }
      resetForms();
      loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const removeRow = (pathName, id, label) => {
    if (!canWrite) return;
    setRemoveRowTarget({ path: pathName, id, label });
  };

  const handleConfirmRemoveRow = async (deletionReason) => {
    if (!removeRowTarget || !canWrite) return;
    const { path: pathName, id } = removeRowTarget;
    setError('');
    try {
      await api(`${pathName}/${id}`, {
        method: 'DELETE',
        body: deletionReasonBody(deletionReason),
      });
      setRemoveRowTarget(null);
      setMsg('Deleted.');
      if (editingCategoryId === id || editingSubId === id) resetForms();
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const startEditCategory = (row) => {
    setEditingSubId('');
    setSubForm(emptySubForm);
    setEditingCategoryId(row._id);
    setCategoryForm({ code: row.code || '', name: row.name || '' });
    setDrawerOpen(true);
  };

  const startEditSub = (row) => {
    setEditingCategoryId('');
    setCategoryForm(emptyCategoryForm);
    setEditingSubId(row._id);
    setSubForm({ categoryId: row.categoryId || '', name: row.name || '' });
    setDrawerOpen(true);
  };

  const searchPlaceholder =
    tab === 'categories' ? 'Search code or category…' : 'Search category or sub category…';

  const drawerEditing = tab === 'categories' ? Boolean(editingCategoryId) : Boolean(editingSubId);
  const drawerTitle =
    tab === 'categories'
      ? drawerEditing
        ? 'Edit category'
        : 'New category'
      : drawerEditing
        ? 'Edit sub category'
        : 'New sub category';

  return (
    <div className="expense-master">
      {(error || msg) && !drawerOpen ? <FeedbackAlerts error={error} message={msg} /> : null}

      <header className="expense-master-header">
        <div className="expense-master-header__top">
          <h3 className="expense-master-title">Expense Master</h3>
          <div className="expense-master-header__actions" role="toolbar" aria-label="Expense master actions">
            <Button type="button" variant="secondary" size="compact" onClick={loadAll} disabled={busy}>
              Refresh
            </Button>
            {canWrite ? (
              <Button type="button" size="compact" onClick={openCreate}>
                <Plus size={16} aria-hidden="true" />
                {tab === 'categories' ? 'Add category' : 'Add sub category'}
              </Button>
            ) : null}
            {excelConfig ? (
              <MasterExcelToolbar
                {...excelConfig}
                canImport={canWrite}
                onImportComplete={loadAll}
                onError={(message) => setError(message)}
                compact
                className="expense-master-excel"
              />
            ) : null}
          </div>
        </div>

        <div className="expense-master-header__controls">
          <div className="expense-master-tabs" role="tablist" aria-label="Expense master views">
            {TABS.map((item) => {
              const count = item.id === 'categories' ? categories.length : subCategories.length;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  className={`expense-master-tab${tab === item.id ? ' is-active' : ''}`}
                  onClick={() => {
                    setTab(item.id);
                    setQ('');
                    setCategoryFilter('');
                    resetForms();
                  }}
                >
                  {item.label}
                  <span className="expense-master-tab__count">{count}</span>
                </button>
              );
            })}
          </div>
          <div className="expense-master-header__find">
            <MasterSearchField
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label="Search expense master"
            />
            {tab === 'subcategories' ? (
              <AdaptiveSelect
                className="expense-master-category-filter"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by expense category"
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.code ? `${c.code} · ${c.name}` : c.name}
                  </option>
                ))}
              </AdaptiveSelect>
            ) : null}
          </div>
        </div>
      </header>

      {canWrite ? (
        <FormShell
          variant="compact-drawer"
          open={drawerOpen}
          onClose={() => !busy && resetForms()}
          title={drawerTitle}
          kicker={tab === 'categories' ? 'Expense Category' : 'Expense Sub-Category'}
          editing={drawerEditing}
          closeDisabled={busy}
          asForm
          formProps={{
            onSubmit: tab === 'categories' ? saveCategory : saveSub,
            className: 'expense-master-form',
          }}
          footer={(
            <>
              <Button type="button" variant="secondary" size="compact" disabled={busy} onClick={resetForms}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="compact" disabled={busy} loading={busy}>
                {drawerEditing ? 'Save' : 'Add'}
              </Button>
            </>
          )}
        >
          {(error || msg) && drawerOpen ? <FeedbackAlerts error={error} message={msg} /> : null}
          {tab === 'categories' ? (
            <FormGrid columns={1} className="expense-master-form-grid expense-master-form-grid--category">
              <div className="field">
                <label htmlFor="em-code">Code</label>
                <input
                  id="em-code"
                  className="field-input"
                  value={categoryForm.code}
                  onChange={(e) => setCategoryForm({ ...categoryForm, code: e.target.value.toUpperCase() })}
                  placeholder="e.g. MED"
                  required
                  maxLength={12}
                  disabled={Boolean(editingCategoryId)}
                />
              </div>
              <div className="field">
                <label htmlFor="em-category">Expense Category</label>
                <input
                  id="em-category"
                  className="field-input"
                  value={categoryForm.name}
                  onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                  placeholder="e.g. Medical Devices"
                  required
                />
              </div>
            </FormGrid>
          ) : (
            <FormGrid columns={1} className="expense-master-form-grid expense-master-form-grid--sub">
              <div className="field">
                <label htmlFor="em-sub-category">Expense Category</label>
                <AdaptiveSelect
                  id="em-sub-category"
                  value={subForm.categoryId}
                  onChange={(e) => setSubForm({ ...subForm, categoryId: e.target.value })}
                  required
                >
                  <option value="">Select category…</option>
                  {categories.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.code ? `${c.code} · ${c.name}` : c.name}
                    </option>
                  ))}
                </AdaptiveSelect>
              </div>
              <div className="field">
                <label htmlFor="em-sub-name">Expense Sub-Category</label>
                <input
                  id="em-sub-name"
                  className="field-input"
                  value={subForm.name}
                  onChange={(e) => setSubForm({ ...subForm, name: e.target.value })}
                  placeholder="e.g. ECG Machine"
                  required
                />
              </div>
            </FormGrid>
          )}
        </FormShell>
      ) : null}

      {tab === 'categories' ? (
        <DataTable
          label="Expense categories"
          rows={filteredCategories}
          rowName={(row) => row.name}
          columns={[
            { key: 'name', label: 'Expense Category', render: (row) => <CellText strong>{row.name}</CellText> },
            { key: 'code', label: 'Code', width: '20%', render: (row) => <CellText code>{row.code}</CellText> },
            {
              key: 'subs',
              label: 'Sub-Categories',
              width: '16%',
              align: 'right',
              render: (row) => subCountByCategory.get(String(row._id)) || 0,
            },
            { key: 'status', label: 'Status', width: '14%', render: (row) => <CellActive active={row.isActive !== false} /> },
          ]}
          actionsMenu
          actions={
            canWrite
              ? (row) => [
                  { label: 'Edit', icon: Pencil, onClick: () => startEditCategory(row) },
                  {
                    label: 'Delete',
                    icon: Trash2,
                    danger: true,
                    onClick: () => removeRow('/logistics/expense-categories', row._id, row.name),
                  },
                ]
              : undefined
          }
          empty={{ title: 'No categories yet' }}
        />
      ) : null}

      {tab === 'subcategories' ? (
        <DataTable
          label="Expense sub-categories"
          rows={filteredSubs}
          rowName={(row) => row.name}
          columns={[
            { key: 'name', label: 'Expense Sub-Category', render: (row) => <CellText strong>{row.name}</CellText> },
            { key: 'category', label: 'Expense Category', render: (row) => <CellText>{row.categoryName}</CellText> },
            { key: 'status', label: 'Status', width: '14%', render: (row) => <CellActive active={row.isActive !== false} /> },
          ]}
          actionsMenu
          actions={
            canWrite
              ? (row) => [
                  { label: 'Edit', icon: Pencil, onClick: () => startEditSub(row) },
                  {
                    label: 'Delete',
                    icon: Trash2,
                    danger: true,
                    onClick: () => removeRow('/logistics/expense-subcategories', row._id, row.name),
                  },
                ]
              : undefined
          }
          empty={{ title: 'No sub-categories yet' }}
        />
      ) : null}

      <DeleteConfirmDialog
        open={Boolean(removeRowTarget)}
        title="Delete record"
        message={`Delete “${removeRowTarget?.label || 'this record'}”? This cannot be undone.`}
        confirmLabel="Delete"
        confirmVariant="danger"
        onConfirm={handleConfirmRemoveRow}
        onCancel={() => setRemoveRowTarget(null)}
      />
    </div>
  );
}
