import { useEffect, useMemo, useRef, useState } from 'react';
import FeedbackBanner from '../../components/ui/FeedbackBanner.jsx';
import { api, downloadExcel } from '../../shared/api.js';
import { MODULE, ACTION } from '../../shared/labels.js';
import { useAuth } from '../../shared/auth.jsx';
import { formatDateTime } from '../../shared/dateFormat.js';
import { resolveUserAvatarSrc } from '../../shared/userAvatar.js';
import PageShell from '../../components/ui/PageShell.jsx';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import MasterFilterShell from '../../components/masters/MasterFilterShell.jsx';
import MasterSearchField from '../../components/masters/MasterSearchField.jsx';
import DeleteConfirmDialog, { deletionReasonBody } from '../../components/ui/DeleteConfirmDialog.jsx';
import { FormGrid } from '../../components/ui/FormLayout.jsx';
import { Camera, Trash2 } from 'lucide-react';
import HeaderPhotoEditorModal from './HeaderPhotoEditorModal.jsx';
import OrgHierarchyPanel from './OrgHierarchyPanel.jsx';
import { personRoleLabel, personStatusLabel } from '../dashboards/opsReviewCatalog.js';
import '../audit/activityLog.css';
import './accessControl.css';
import './headerPhotoEditor.css';
import {
  DESIGNATION_ACCESS_TEMPLATES,
  getDesignationAccessTemplate,
} from './designationAccess.js';
import {
  buildUserAccessDraft,
  hasAnyModuleAccess,
  permissionsFromModuleMatrix,
  preserveUnmappedPermissions,
  tierGroupsForModule,
  tierIsOnInMatrix,
  tiersForModule,
  toggleModuleTierInMatrix,
} from './moduleAccessTiers.js';

const DEFAULT_DESIGNATIONS = [
  'Business Head',
  'Camp Coordinator',
  'Ops. Manager',
  'Ops. Support Team',
  'Team Leader',
];

const SYSTEM_ROLES = ['Super Admin', 'Admin', 'User'];

const EMPTY_USER = {
  email: '',
  fullName: '',
  phone: '',
  designation: '',
  systemRole: 'User',
  reportingManagerId: '',
  password: '',
  passwordConfirm: '',
  roleIds: [],
  moduleAccess: {},
  isActive: true,
};

function getInitials(fullName = '', email = '') {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  const local = String(email || '').split('@')[0] || '?';
  return local.slice(0, 2).toUpperCase();
}

function roleIdOf(r) {
  return String(r?._id || r?.id || r || '');
}

/** Align legacy designation labels to the locked Access Control picklist. */
function canonicalizeDesignation(value) {
  const key = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\s+/g, ' ');
  const map = {
    'healthcare camp coordinator': 'Camp Coordinator',
    'ops support team': 'Ops. Support Team',
    manager: 'Ops. Manager',
    'operations manager': 'Ops. Manager',
    'operations head': 'Ops. Manager',
    'operations leader': 'Ops. Manager',
    'product manager': 'Ops. Manager',
    'senior manager': 'Ops. Manager',
    'senior team lead': 'Ops. Manager',
    'team lead': 'Team Leader',
    director: 'Business Head',
    'vice president': 'Business Head',
    'head of department': 'Business Head',
    accounts: 'Ops. Support Team',
    'data analyst': 'Ops. Support Team',
    'individual contributor': 'Ops. Support Team',
    'logistics associate': 'Ops. Support Team',
    'system analyst': 'Ops. Support Team',
    'training manager': 'Ops. Support Team',
  };
  if (map[key]) return map[key];
  const raw = String(value || '').trim();
  return DEFAULT_DESIGNATIONS.includes(raw) ? raw : raw;
}

function buildUserDraftFromRecord(user, modules, roles) {
  if (!user) return { ...EMPTY_USER };
  const access = buildUserAccessDraft(user, modules, roles, roleIdOf);
  return {
    email: user.email || '',
    username: user.username || '',
    fullName: user.fullName || '',
    phone: user.phone || '',
    designation: canonicalizeDesignation(user.designation || ''),
    systemRole: user.systemRole || 'User',
    reportingManagerId: user.reportingManagerId ? String(user.reportingManagerId) : '',
    password: '',
    passwordConfirm: '',
    roleIds: access.roleIds,
    moduleAccess: access.moduleAccess,
    isActive: user.isActive !== false,
  };
}

function resolveAccessPayload(userDraft, modules, roles, previousPermissions = []) {
  const adminRole = roles.find((r) => r.permissions?.includes('*'));
  const adminRoleId = adminRole ? roleIdOf(adminRole) : '';
  const hasAdmin = Boolean(adminRoleId && userDraft.roleIds.includes(adminRoleId));
  if (hasAdmin) {
    return { roleIds: [adminRoleId], grantedPermissions: [] };
  }
  const fromMatrix = permissionsFromModuleMatrix(modules, userDraft.moduleAccess);
  const grantedPermissions = preserveUnmappedPermissions(
    modules,
    fromMatrix,
    previousPermissions
  );
  if (!grantedPermissions.length) {
    return null;
  }
  return { roleIds: [], grantedPermissions };
}

function draftSyncKey(userId, modules, roles) {
  return `${userId}|m:${modules?.length || 0}|r:${roles?.length || 0}`;
}

function mergeUserRecord(users, saved) {
  if (!saved?.id) return users;
  const idx = users.findIndex((u) => String(u.id) === String(saved.id));
  if (idx < 0) return [...users, saved];
  const next = [...users];
  next[idx] = saved;
  return next;
}

function formatWhen(iso) {
  if (!iso) return null;
  return formatDateTime(iso) === '-' ? null : formatDateTime(iso);
}

export default function RolePermissionMasterPage() {
  const { user: me, refreshMe, isSuperAdmin } = useAuth();
  // Access Control is Super Admin (systemRole) only — route + APIs enforce the same.
  const canWrite = isSuperAdmin();
  const avatarInputRef = useRef(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [pendingCropFile, setPendingCropFile] = useState(null);
  const canDelete = canWrite;
  const canGrantAdmin = canWrite;
  const canViewUsers = canWrite;
  const [tab, setTab] = useState('users');

  const [roles, setRoles] = useState([]);
  const [modules, setModules] = useState([]);

  const [users, setUsers] = useState([]);
  const [userQ, setUserQ] = useState('');
  const [userDraft, setUserDraft] = useState(EMPTY_USER);
  const [editingUserId, setEditingUserId] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);
  const [designations, setDesignations] = useState([]);
  const [designationTemplates, setDesignationTemplates] = useState({});

  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleteUserConfirm, setDeleteUserConfirm] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const usersLoadSeq = useRef(0);
  const skipDraftSyncRef = useRef(false);
  const syncedUserIdRef = useRef('');

  const editingUser = useMemo(
    () => users.find((u) => String(u.id) === String(editingUserId)) || null,
    [users, editingUserId]
  );

  const filteredUsers = useMemo(() => {
    const q = userQ.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => {
      const hay = [
        u.fullName,
        u.email,
        u.systemRole,
        u.designation,
        u.reportingManager?.fullName,
        ...(u.roles || []).map((r) => r.name),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [users, userQ]);

  const loadRoles = () =>
    Promise.all([api('/users/roles'), api('/users/permissions')]).then(([r, p]) => {
      setRoles(r.data || []);
      setModules(p.data?.modules || []);
    });

  const loadUsers = () => {
    const seq = ++usersLoadSeq.current;
    return api('/users?limit=200')
      .then((r) => {
        if (seq !== usersLoadSeq.current) return;
        const rows = r.data || [];
        setUsers(rows);
        setEditingUserId((cur) => cur || rows[0]?.id || '');
      })
      .catch((e) => {
        if (seq !== usersLoadSeq.current) return;
        if (canViewUsers) setError(e.message);
      });
  };

  const load = () =>
    Promise.all([loadRoles(), canViewUsers ? loadUsers() : Promise.resolve()]).catch((e) =>
      setError(e.message)
    );

  useEffect(() => {
    load();
    if (canViewUsers) {
      api('/users/designations')
        .then((res) => {
          setDesignations((res.data || []).filter(Boolean));
          setDesignationTemplates({
            ...DESIGNATION_ACCESS_TEMPLATES,
            ...(res.accessTemplates || {}),
          });
        })
        .catch(() => {
          setDesignations(DEFAULT_DESIGNATIONS);
          setDesignationTemplates({ ...DESIGNATION_ACCESS_TEMPLATES });
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (skipDraftSyncRef.current) {
      skipDraftSyncRef.current = false;
      return;
    }
    if (creatingUser) {
      syncedUserIdRef.current = '';
      return;
    }
    if (!editingUserId) {
      syncedUserIdRef.current = '';
      setUserDraft(EMPTY_USER);
      return;
    }
    // Wait for the permission catalog so View/Edit/Request toggles hydrate correctly.
    if (!modules.length) return;

    const user = users.find((u) => String(u.id) === String(editingUserId));
    if (!user) return;

    const userKey = draftSyncKey(editingUserId, modules, roles);
    if (syncedUserIdRef.current === userKey) return;

    syncedUserIdRef.current = userKey;
    setUserDraft(buildUserDraftFromRecord(user, modules, roles));
  }, [editingUserId, creatingUser, users, modules, roles]);

  const toggleUserRole = (roleId) => {
    if (!canWrite) return;
    const id = String(roleId);
    const role = roles.find((r) => roleIdOf(r) === id);
    const isAdmin = role?.permissions?.includes('*');
    if (isAdmin && !canGrantAdmin) {
      setError('Only an Admin can assign Admin all Access');
      return;
    }
    setUserDraft((prev) => {
      const has = prev.roleIds.includes(id);
      if (isAdmin) {
        return has
          ? { ...prev, roleIds: [], moduleAccess: { ...prev.moduleAccess } }
          : { ...prev, roleIds: [id], moduleAccess: {} };
      }
      if (has) {
        return { ...prev, roleIds: prev.roleIds.filter((x) => x !== id) };
      }
      const adminRole = roles.find((r) => r.permissions?.includes('*'));
      const adminId = adminRole ? roleIdOf(adminRole) : '';
      return { ...prev, roleIds: [...prev.roleIds.filter((x) => x !== adminId), id] };
    });
  };

  const toggleModuleTier = (module, tier) => {
    if (!canWrite) return;
    setUserDraft((prev) => {
      const adminRole = roles.find((r) => r.permissions?.includes('*'));
      const adminId = adminRole ? roleIdOf(adminRole) : '';
      return {
        ...prev,
        roleIds: adminId ? prev.roleIds.filter((x) => x !== adminId) : prev.roleIds,
        moduleAccess: toggleModuleTierInMatrix(prev.moduleAccess, module, tier),
      };
    });
  };

  const startCreateUser = () => {
    setTab('users');
    setCreatingUser(true);
    setEditingUserId('');
    syncedUserIdRef.current = '';
    setUserDraft({ ...EMPTY_USER });
    setMsg('');
    setError('');
  };

  const cancelUserForm = () => {
    setCreatingUser(false);
    syncedUserIdRef.current = '';
    setEditingUserId(users[0]?.id || '');
    setUserDraft(EMPTY_USER);
  };

  const openPersonFromHierarchy = (userId) => {
    if (!userId) return;
    setTab('users');
    setCreatingUser(false);
    syncedUserIdRef.current = '';
    setEditingUserId(String(userId));
    setMsg('');
    setError('');
  };

  const managerOptions = useMemo(() => {
    const excludeId = creatingUser ? '' : String(editingUserId || '');
    return users
      .filter((u) => u.isActive !== false && String(u.id) !== excludeId)
      .sort((a, b) => (a.fullName || a.email).localeCompare(b.fullName || b.email));
  }, [users, creatingUser, editingUserId]);

  const designationOptions = useMemo(
    () => [...(designations.length ? designations : DEFAULT_DESIGNATIONS)],
    [designations]
  );

  const saveUser = async (e) => {
    e.preventDefault();
    if (!canWrite) return;
    const previousPermissions = creatingUser
      ? []
      : editingUser?.permissions || editingUser?.grantedPermissions || [];
    const access = resolveAccessPayload(userDraft, modules, roles, previousPermissions);
    if (!access) {
      setError('Assign at least one access option in Control Center below');
      return;
    }
    const pwd = userDraft.password.trim();
    if (creatingUser || pwd) {
      if (pwd.length < 12) {
        setError('Password must be at least 12 characters');
        return;
      }
      if (pwd !== userDraft.passwordConfirm) {
        setError('Password and confirmation do not match');
        return;
      }
    }
    setBusy(true);
    setError('');
    setMsg('');
    try {
      if (creatingUser) {
        const { data } = await api('/users', {
          method: 'POST',
          body: {
            email: userDraft.email,
            fullName: userDraft.fullName,
            phone: userDraft.phone,
            designation: userDraft.designation,
            systemRole: userDraft.systemRole,
            reportingManagerId: userDraft.reportingManagerId || null,
            password: pwd,
            roleIds: access.roleIds,
            grantedPermissions: access.grantedPermissions,
          },
        });
        setCreatingUser(false);
        skipDraftSyncRef.current = true;
        syncedUserIdRef.current = draftSyncKey(data.id, modules, roles);
        setUsers((prev) => mergeUserRecord(prev, data));
        setEditingUserId(data.id);
        setUserDraft(buildUserDraftFromRecord(data, modules, roles));
        void loadUsers();
        setMsg('Person created.');
      } else if (editingUserId) {
        const wasActive = editingUser?.isActive !== false;
        const body = {
          fullName: userDraft.fullName,
          phone: userDraft.phone,
          designation: userDraft.designation,
          systemRole: userDraft.systemRole,
          reportingManagerId: userDraft.reportingManagerId || null,
          roleIds: access.roleIds,
          grantedPermissions: access.grantedPermissions,
          isActive: userDraft.isActive,
        };
        if (pwd) body.password = pwd;
        const { data } = await api(`/users/${editingUserId}`, { method: 'PATCH', body });
        skipDraftSyncRef.current = true;
        syncedUserIdRef.current = draftSyncKey(data.id, modules, roles);
        setUsers((prev) => mergeUserRecord(prev, data));
        setUserDraft(buildUserDraftFromRecord(data, modules, roles));
        void loadUsers();
        const blocked = wasActive && data.isActive === false;
        const unblocked = !wasActive && data.isActive !== false;
        setMsg(
          pwd
            ? 'Password and access saved. Use the new password on next sign-in.'
            : blocked
              ? 'Person blocked: they cannot sign in.'
              : unblocked
                ? 'Person unblocked: they can sign in again.'
              : 'Changes saved.'
        );
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const removeUser = () => {
    if (!editingUserId || !canDelete) return;
    if (String(editingUserId) === String(me?.id || me?._id)) return;
    setDeleteUserConfirm(true);
  };

  const executeRemoveUser = async (deletionReason) => {
    setBusy(true);
    setError('');
    setMsg('');
    try {
      await api(`/users/${editingUserId}`, {
        method: 'DELETE',
        body: deletionReasonBody(deletionReason),
      });
      setDeleteUserConfirm(false);
      syncedUserIdRef.current = '';
      setEditingUserId('');
      setUserDraft(EMPTY_USER);
      await loadUsers();
      setMsg('Person deleted.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCroppedAvatar = async (croppedFile) => {
    if (!croppedFile || !editingUserId || !canWrite || avatarBusy) return;
    setAvatarBusy(true);
    setError('');
    setMsg('');
    try {
      const body = new FormData();
      body.append('avatar', croppedFile);
      const { data } = await api(`/users/${editingUserId}/avatar`, {
        method: 'POST',
        body,
      });
      skipDraftSyncRef.current = true;
      syncedUserIdRef.current = draftSyncKey(data.id, modules, roles);
      setUsers((prev) => mergeUserRecord(prev, data));
      if (String(me?.id) === String(data.id)) {
        await refreshMe?.();
      }
      setMsg('Header photo updated.');
      setCropModalOpen(false);
      setPendingCropFile(null);
    } catch (err) {
      setError(err?.message || 'Could not upload photo');
      throw err;
    } finally {
      setAvatarBusy(false);
    }
  };

  const downloadMaster = async () => {
    setError('');
    setExportBusy(true);
    try {
      await downloadExcel('/users/export', 'Users_Master.xlsx');
    } catch (err) {
      setError(err.message);
    } finally {
      setExportBusy(false);
    }
  };

  const passwordChangedLabel = formatWhen(editingUser?.passwordChangedAt);
  const activeCount = users.filter((u) => u.isActive !== false).length;
  const adminCount = users.filter((u) => u.roles?.some((r) => r.permissions?.includes('*'))).length;

  const renderUserAccessGrid = () => {
    const adminRole = roles.find((r) => r.permissions?.includes('*'));
    const adminRoleId = adminRole ? roleIdOf(adminRole) : '';
    const hasAdmin = Boolean(adminRoleId && userDraft.roleIds.includes(adminRoleId));
    const designationTemplate = getDesignationAccessTemplate(
      userDraft.designation,
      designationTemplates
    );

    return (
      <section className="rp-section rp-section--modules">
        <h4>Control Center</h4>
        <p className="muted rp-hint">
          Configure application-level privilege tiers. Options on one application do not cascade to another.
          Select <strong>All</strong> to grant every available action for a single application.
          For <strong>Request One</strong>, <em>Module access</em> (View / Request / Approve) is separate from{' '}
          <em>Team inbox</em>. Each team inbox is type-isolated — Hiring never opens Finance, and vice versa.
          Creators and their Reporting Manager still see their own tickets.
        </p>
        {designationTemplate && (
          <div className="rp-hint--template">
            Suggested access bundle for <strong>{userDraft.designation}</strong>:{' '}
            {designationTemplate.summary}
          </div>
        )}
        <div className="rp-module-grid">
          {adminRole && (
            <div className="rp-module-row rp-module-row--admin">
              <div className="rp-module-card-copy">
                <strong>Admin all Access</strong>
                <span className="muted">Full, unrestricted administrative privilege across all 8 modules</span>
              </div>
              <div className="rp-module-toggles">
                <label className={`access-toggle ${hasAdmin ? 'is-on' : ''}`}>
                  <input
                    type="checkbox"
                    checked={hasAdmin}
                    disabled={!canWrite || !canGrantAdmin}
                    onChange={() => toggleUserRole(adminRoleId)}
                  />
                  Admin
                </label>
              </div>
            </div>
          )}
          {modules.map((m) => {
            const moduleTiers = tiersForModule(m);
            if (!moduleTiers.length) return null;
            const tierGroups = tierGroupsForModule(m);
            const hasProcessGroup = tierGroups.some((group) => group.id === 'process');
            const moduleActive = hasAnyModuleAccess({ [m.id]: userDraft.moduleAccess[m.id] });
            const allOn = tierIsOnInMatrix(m, { id: 'all' }, userDraft.moduleAccess);
            const accessGroup = tierGroups.find((group) => group.id === 'access');
            const processGroup = tierGroups.find((group) => group.id === 'process');
            return (
              <div
                key={m.id}
                className={`rp-module-row ${hasProcessGroup ? 'rp-module-row--request-one' : ''} ${hasAdmin ? 'is-muted' : ''} ${moduleActive || allOn ? 'is-active' : ''}`}
              >
                <div className="rp-module-card-copy">
                  <strong>{m.label}</strong>
                  <span className="muted">{m.description}</span>
                </div>
                <div className={`rp-module-toggles ${hasProcessGroup ? 'rp-module-toggles--end' : ''}`}>
                  {(accessGroup?.tiers || moduleTiers).map((tier) => {
                    const on = tierIsOnInMatrix(m, tier, userDraft.moduleAccess);
                    return (
                      <label
                        key={`${m.id}-${tier.id}`}
                        className={`access-toggle ${tier.id === 'all' ? 'access-toggle--all' : ''} ${on ? 'is-on' : ''}`}
                        title={
                          tier.id === 'all'
                            ? 'Select every access level for this application'
                            : `${tier.label} access for ${m.label}`
                        }
                      >
                        <input
                          type="checkbox"
                          checked={on}
                          disabled={!canWrite || hasAdmin}
                          onChange={() => toggleModuleTier(m, tier)}
                        />
                        {tier.label}
                      </label>
                    );
                  })}
                </div>
                {processGroup ? (
                  <div className="rp-request-team-inbox">
                    <div className="rp-request-team-inbox__head">
                      <strong>{processGroup.label}</strong>
                      <span className="muted">
                        {processGroup.hint ||
                          'Grant the inbox for each request type this person processes'}
                      </span>
                    </div>
                    <div className="rp-request-team-grid" role="group" aria-label="Request One team inbox">
                      {processGroup.tiers.map((tier) => {
                        const on = tierIsOnInMatrix(m, tier, userDraft.moduleAccess);
                        return (
                          <label
                            key={`${m.id}-${tier.id}`}
                            className={`rp-request-team-card ${on ? 'is-on' : ''}`}
                            title={`${tier.label} · ${tier.team || 'Team'} inbox`}
                          >
                            <input
                              type="checkbox"
                              checked={on}
                              disabled={!canWrite || hasAdmin}
                              onChange={() => toggleModuleTier(m, tier)}
                            />
                            <span className="rp-request-team-card__copy">
                              <strong>{tier.label}</strong>
                              <span>{tier.team || 'Team'}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <PageShell
      breadcrumbs={[{ to: '/', label: MODULE.HOME }, { label: MODULE.ROLES_PERMISSIONS }]}
      title={MODULE.ROLES_PERMISSIONS}
      description="Manage user credentials, organization designations, application access tiers, and reporting lines."
      actions={
        <>
          <button
            className="btn secondary"
            type="button"
            disabled={exportBusy || !canViewUsers}
            onClick={downloadMaster}
          >
            {exportBusy ? ACTION.DOWNLOADING : ACTION.DOWNLOAD_EXCEL}
          </button>
          {canWrite && (
            <button className="btn" type="button" onClick={startCreateUser}>
              New person
            </button>
          )}
        </>
      }
    >
      <div className="rp-tabs" role="tablist" aria-label="Access Control sections">
        <button
          type="button"
          role="tab"
          className={`rp-tab ${tab === 'users' ? 'is-active' : ''}`}
          aria-selected={tab === 'users'}
          onClick={() => setTab('users')}
        >
          People <span className="rp-tab-count">{users.length}</span>
        </button>
        {canViewUsers && (
          <button
            type="button"
            role="tab"
            className={`rp-tab ${tab === 'hierarchy' ? 'is-active' : ''}`}
            aria-selected={tab === 'hierarchy'}
            onClick={() => setTab('hierarchy')}
          >
            Org hierarchy
          </button>
        )}
      </div>

      {error && <p className="error">{error}</p>}
      {msg && <FeedbackBanner variant="success">{msg}</FeedbackBanner>}

      {tab === 'users' && (
        <div className="rp-layout">
          <aside className="card rp-panel rp-panel--list">
            <div className="rp-panel-head">
              <div className="rp-panel-head-top">
                <h3>People Directory</h3>
                <span className="rp-panel-user-count">
                  {filteredUsers.length} of {users.length}
                </span>
              </div>
              {canViewUsers ? (
                <MasterFilterShell>
                  <MasterSearchField
                    value={userQ}
                    onChange={(e) => setUserQ(e.target.value)}
                    placeholder="Search name, email, role…"
                    aria-label="Search people"
                  />
                </MasterFilterShell>
              ) : null}
            </div>
            {!canViewUsers && (
              <p className="muted">You do not have permission to see the people list.</p>
            )}
            <div className="role-list">
              {filteredUsers.map((u) => {
                const isSelected = !creatingUser && String(editingUserId) === String(u.id);
                const isSelf = String(u.id) === String(me?.id);
                const isInactive = u.isActive === false;
                return (
                  <button
                    key={u.id}
                    type="button"
                    className={`role-list-item ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => {
                      setCreatingUser(false);
                      syncedUserIdRef.current = '';
                      setEditingUserId(u.id);
                      setMsg('');
                      setError('');
                    }}
                  >
                    <div className="role-list-item-avatar" aria-hidden="true">
                      {u.avatarUrl ? (
                        <img src={resolveUserAvatarSrc(u.avatarUrl)} alt="" />
                      ) : (
                        getInitials(u.fullName, u.email)
                      )}
                    </div>
                    <div className="role-list-item-body">
                      <div className="activity-log-row__top">
                        <strong>
                          {u.fullName || u.email}
                          {isSelf ? ' (you)' : ''}
                        </strong>
                        <span
                          className={`activity-log-status${
                            isInactive ? ' activity-log-status--bad' : ' activity-log-status--ok'
                          }`}
                        >
                          {personStatusLabel(u)}
                        </span>
                      </div>
                      <span className="muted activity-log-row__meta">
                        {u.systemRole || personRoleLabel(u)}
                      </span>
                    </div>
                  </button>
                );
              })}
              {canViewUsers && !filteredUsers.length && (
                <p className="muted rp-empty">{users.length ? 'No matches found.' : 'No people registered yet.'}</p>
              )}
            </div>
          </aside>

          <form className="card rp-panel" onSubmit={saveUser} autoComplete="off">
            {!creatingUser && !editingUser ? (
              <div className="rp-empty-state">
                <h3>Person details</h3>
                <p className="muted">Select someone from the left directory, or click "New person" above.</p>
              </div>
            ) : (
              <>
                <h3>{creatingUser ? 'Create person' : editingUser?.fullName || 'Person details'}</h3>
                {editingUser && !creatingUser && (
                  <p className="muted rp-sub">{editingUser.email}</p>
                )}

                <section className="rp-section">
                  <h4>Profile & Identity</h4>
                  {!creatingUser && editingUserId ? (
                    <div className="rp-avatar-card">
                      <div className="rp-avatar-main">
                        <div className="rp-avatar-preview-wrap">
                          <button
                            type="button"
                            className="rp-avatar-preview-btn"
                            disabled={!canWrite || avatarBusy}
                            onClick={() => avatarInputRef.current?.click()}
                            title={canWrite ? 'Click to change photo' : undefined}
                            aria-label="Profile avatar image. Click to change photo."
                          >
                            {editingUser?.avatarUrl ? (
                              <img
                                src={resolveUserAvatarSrc(editingUser.avatarUrl)}
                                alt=""
                              />
                            ) : (
                              <span>{getInitials(userDraft.fullName, userDraft.email)}</span>
                            )}
                            {canWrite && !avatarBusy && (
                              <span className="rp-avatar-hover-overlay" aria-hidden="true">
                                <Camera size={14} />
                                <span>Change</span>
                              </span>
                            )}
                          </button>
                        </div>
                        <div className="rp-avatar-copy">
                          <div className="rp-avatar-title-row">
                            <p className="rp-avatar-title">Header photo</p>
                            {editingUser?.avatarUrl ? (
                              <span className="rp-avatar-tag rp-avatar-tag--active">Custom photo</span>
                            ) : (
                              <span className="rp-avatar-tag">Default initials</span>
                            )}
                          </div>
                          <p className="rp-avatar-hint">
                            Shown in the app header. JPEG, PNG, WebP, or GIF · max 2 MB.
                          </p>
                          <div className="rp-avatar-actions">
                            <input
                              ref={avatarInputRef}
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/gif"
                              hidden
                              onChange={(event) => {
                                const file = event.target.files?.[0];
                                event.target.value = '';
                                if (!file || !editingUserId || !canWrite || avatarBusy) return;
                                if (file.size > 10 * 1024 * 1024) {
                                  setError('Photo must be 10 MB or smaller to edit');
                                  return;
                                }
                                setError('');
                                setMsg('');
                                setPendingCropFile(file);
                                setCropModalOpen(true);
                              }}
                            />
                            <button
                              type="button"
                              className="rp-avatar-action-btn rp-avatar-action-btn--change"
                              disabled={!canWrite || avatarBusy}
                              onClick={() => avatarInputRef.current?.click()}
                            >
                              <Camera size={14} aria-hidden="true" />
                              <span>{avatarBusy ? 'Saving…' : editingUser?.avatarUrl ? 'Change photo' : 'Upload photo'}</span>
                            </button>
                            {editingUser?.avatarUrl ? (
                              <button
                                type="button"
                                className="rp-avatar-action-btn rp-avatar-action-btn--remove"
                                disabled={!canWrite || avatarBusy}
                                onClick={async () => {
                                  if (!editingUserId || avatarBusy) return;
                                  setAvatarBusy(true);
                                  setError('');
                                  setMsg('');
                                  try {
                                    const { data } = await api(`/users/${editingUserId}/avatar`, {
                                      method: 'DELETE',
                                    });
                                    skipDraftSyncRef.current = true;
                                    syncedUserIdRef.current = draftSyncKey(data.id, modules, roles);
                                    setUsers((prev) => mergeUserRecord(prev, data));
                                    if (String(me?.id) === String(data.id)) {
                                      await refreshMe?.();
                                    }
                                    setMsg('Header photo removed.');
                                  } catch (err) {
                                    setError(err.message || 'Could not remove photo');
                                  } finally {
                                    setAvatarBusy(false);
                                  }
                                }}
                              >
                                <Trash2 size={13} aria-hidden="true" />
                                <span>Remove</span>
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div className="rp-avatar-simulation" aria-hidden="true">
                        <span className="rp-simulation-label">App Header Preview</span>
                        <div className="rp-simulation-pill">
                          <div className="header-avatar">
                            {editingUser?.avatarUrl ? (
                              <img src={resolveUserAvatarSrc(editingUser.avatarUrl)} alt="" />
                            ) : (
                              <span>{getInitials(userDraft.fullName, userDraft.email)}</span>
                            )}
                          </div>
                          <span className="rp-simulation-name">{editingUser?.fullName || userDraft.fullName || 'User'}</span>
                        </div>
                      </div>
                    </div>
                  ) : null}
                  <FormGrid className="rp-form-grid">
                    <div className="field">
                      <label>Full name *</label>
                      <input
                        className="field-input"
                        required
                        value={userDraft.fullName}
                        disabled={!canWrite}
                        autoComplete="off"
                        onChange={(e) => setUserDraft({ ...userDraft, fullName: e.target.value })}
                        placeholder="e.g. Priya Sharma"
                      />
                    </div>
                    <div className="field">
                      <label>Email *</label>
                      <input
                        className="field-input"
                        required
                        type="email"
                        value={userDraft.email}
                        disabled={!canWrite || !creatingUser}
                        autoComplete="off"
                        onChange={(e) => setUserDraft({ ...userDraft, email: e.target.value })}
                        placeholder="name@tylo.com"
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="user-system-role">System role *</label>
                      <AdaptiveSelect
                        id="user-system-role"
                        aria-label="System role"
                        required
                        value={userDraft.systemRole}
                        disabled={!canWrite}
                        placeholder="Select system role"
                        onChange={(e) =>
                          setUserDraft((prev) => ({ ...prev, systemRole: e.target.value }))
                        }
                      >
                        {SYSTEM_ROLES.map((role) => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </AdaptiveSelect>
                    </div>
                    <div className="field">
                      <label>Phone</label>
                      <input
                        className="field-input"
                        value={userDraft.phone}
                        disabled={!canWrite}
                        autoComplete="off"
                        onChange={(e) => setUserDraft({ ...userDraft, phone: e.target.value })}
                        placeholder="+91 9876543210"
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="user-designation">Designation</label>
                      <AdaptiveSelect
                        id="user-designation"
                        aria-label="Designation"
                        value={userDraft.designation}
                        disabled={!canWrite}
                        placeholder="Select designation"
                        onChange={(e) =>
                          setUserDraft((prev) => ({ ...prev, designation: e.target.value }))
                        }
                      >
                        <option value="">Select designation</option>
                        {designationOptions.map((title) => (
                          <option key={title} value={title}>
                            {title}
                          </option>
                        ))}
                      </AdaptiveSelect>
                    </div>
                    <div className="field">
                      <label htmlFor="user-reporting-manager">Reporting manager</label>
                      <AdaptiveSelect
                        id="user-reporting-manager"
                        aria-label="Reporting manager"
                        value={userDraft.reportingManagerId}
                        disabled={!canWrite}
                        placeholder="None (top of line)"
                        onChange={(e) =>
                          setUserDraft({ ...userDraft, reportingManagerId: e.target.value })
                        }
                      >
                        <option value="">None (top of line)</option>
                        {managerOptions.map((person) => (
                          <option key={person.id} value={person.id}>
                            {person.fullName || person.email}
                            {person.designation ? ` · ${person.designation}` : ''}
                          </option>
                        ))}
                      </AdaptiveSelect>
                    </div>
                  </FormGrid>
                </section>

                <section className="rp-section">
                  <h4>Authentication & Credentials</h4>
                  <p className="muted rp-hint">
                    {creatingUser
                      ? 'Password must contain at least 12 characters.'
                      : passwordChangedLabel
                        ? `Password last changed on ${passwordChangedLabel}. Leave fields blank to keep the current password.`
                        : 'Leave blank to preserve current password (minimum 12 characters when resetting).'}
                  </p>
                  <FormGrid className="rp-form-grid">
                    <div className="field">
                      <label>{creatingUser ? 'Password *' : 'New password'}</label>
                      <input
                        className="field-input"
                        required={creatingUser}
                        type="password"
                        minLength={12}
                        value={userDraft.password}
                        disabled={!canWrite}
                        placeholder="Minimum 12 characters"
                        autoComplete="new-password"
                        onChange={(e) => setUserDraft({ ...userDraft, password: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label>{creatingUser ? 'Confirm *' : 'Confirm new'}</label>
                      <input
                        className="field-input"
                        required={creatingUser || Boolean(userDraft.password)}
                        type="password"
                        minLength={12}
                        value={userDraft.passwordConfirm}
                        disabled={!canWrite}
                        placeholder="Repeat password"
                        autoComplete="new-password"
                        onChange={(e) =>
                          setUserDraft({ ...userDraft, passwordConfirm: e.target.value })
                        }
                      />
                    </div>
                  </FormGrid>
                </section>

                {renderUserAccessGrid()}

                {!creatingUser && (
                  <section className="rp-section">
                    <h4>Account Status & Governance</h4>
                    <label
                      className={`perm-check ${userDraft.isActive ? 'is-on' : 'is-blocked'}`}
                    >
                      <input
                        type="checkbox"
                        checked={userDraft.isActive}
                        disabled={
                          !canWrite ||
                          String(editingUserId) === String(me?.id || me?._id)
                        }
                        onChange={(e) =>
                          setUserDraft({ ...userDraft, isActive: e.target.checked })
                        }
                      />
                      <span>
                        <strong>{userDraft.isActive ? 'Can sign in (Active)' : 'Cannot sign in (Blocked)'}</strong>
                        <em>
                          {userDraft.isActive
                            ? 'Active account permitted to authenticate and access authorized TYLO ONE features.'
                            : 'Deactivated account. User is prohibited from signing in until re-enabled.'}
                        </em>
                      </span>
                    </label>
                  </section>
                )}

                {canWrite && (
                  <div className="rp-actions">
                    <button className="btn" type="submit" disabled={busy}>
                      {busy
                        ? 'Saving…'
                        : creatingUser
                          ? 'Add person'
                          : 'Update'}
                    </button>
                    {(creatingUser || editingUserId) && (
                      <button
                        className="btn secondary"
                        type="button"
                        disabled={busy}
                        onClick={cancelUserForm}
                      >
                        Cancel
                      </button>
                    )}
                    {!creatingUser &&
                      editingUserId &&
                      String(editingUserId) !== String(me?.id || me?._id) &&
                      canDelete && (
                        <button
                          className="btn danger"
                          type="button"
                          disabled={busy}
                          onClick={removeUser}
                        >
                          Delete
                        </button>
                      )}
                  </div>
                )}
              </>
            )}
          </form>
        </div>
      )}

      {tab === 'hierarchy' && canViewUsers && (
        <OrgHierarchyPanel canWrite={canWrite} onEditPerson={openPersonFromHierarchy} />
      )}
      <DeleteConfirmDialog
        open={deleteUserConfirm}
        title="Delete User"
        message={`Delete “${editingUser?.fullName || editingUser?.email}”? This action cannot be undone.`}
        confirmLabel={busy ? 'Deleting…' : 'Delete Person'}
        confirmVariant="danger"
        loading={busy}
        onConfirm={executeRemoveUser}
        onCancel={() => {
          if (!busy) setDeleteUserConfirm(false);
        }}
      />
      <HeaderPhotoEditorModal
        open={cropModalOpen}
        file={pendingCropFile}
        userName={editingUser?.fullName || userDraft.fullName}
        onSave={handleSaveCroppedAvatar}
        onCancel={() => {
          setCropModalOpen(false);
          setPendingCropFile(null);
        }}
      />
    </PageShell>
  );
}
