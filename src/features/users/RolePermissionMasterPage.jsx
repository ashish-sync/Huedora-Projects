import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import FeedbackBanner from '../../components/ui/FeedbackBanner.jsx';
import { api, downloadExcel } from '../../shared/api.js';
import { MODULE, ACTION } from '../../shared/labels.js';
import { useAuth } from '../../shared/auth.jsx';
import { formatDateTime } from '../../shared/dateFormat.js';
import { resolveUserAvatarSrc } from '../../shared/userAvatar.js';
import PageShell from '../../components/ui/PageShell.jsx';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import PersonalDetailFields, { personalDetailsOf } from '../../components/PersonalDetailFields.jsx';
import MasterFilterShell from '../../components/masters/MasterFilterShell.jsx';
import MasterSearchField from '../../components/masters/MasterSearchField.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import DeleteConfirmDialog, { deletionReasonBody } from '../../components/ui/DeleteConfirmDialog.jsx';
import { FormGrid } from '../../components/ui/FormLayout.jsx';
import { Camera, Plus, Trash2 } from 'lucide-react';
import HeaderPhotoEditorModal from './HeaderPhotoEditorModal.jsx';
import AccessCheckPanel from './AccessCheckPanel.jsx';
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
/** Shift ids are shared with Break Monitoring on the server. */
const SHIFT_STARTS = [['A', '09:00 AM'], ['B', '09:30 AM'], ['C', '10:00 AM']];

const EMPTY_USER = {
  email: '',
  fullName: '',
  phone: '',
  designation: '',
  systemRole: 'User',
  reportingManagerId: '',
  shift: '',
  ...personalDetailsOf(null),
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
    shift: user.shift || '',
    ...personalDetailsOf(user),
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

/** Editor tabs; each owns a slice of the draft so unsaved changes can be flagged per tab. */
const EDITOR_TABS = [
  { id: 'profile', label: 'Profile' },
  { id: 'access', label: 'Access' },
  { id: 'security', label: 'Security' },
];

/** Fixed permission-grid columns; any other tier of a module goes in its "More" cell. */
const MATRIX_COLUMNS = [
  { id: 'all', label: 'All' },
  { id: 'requester', label: 'Request' },
  { id: 'viewer', label: 'View' },
  { id: 'editor', label: 'Edit' },
  { id: 'approver', label: 'Approve' },
  { id: 'manager', label: 'Manage' },
];
const MATRIX_COLUMN_IDS = new Set(MATRIX_COLUMNS.map((c) => c.id));

/**
 * Comparable snapshot of each editor tab's fields. Access compares the ticked boxes per module
 * (order-free), not the permission keys they resolve to: modules share some keys, so unticking
 * one box can leave the key set unchanged while the person clearly made an edit.
 */
export function draftFingerprints(draft, modules = []) {
  const d = draft || EMPTY_USER;
  const sorted = (list) => [...new Set((list || []).map(String))].sort();
  const ticked = (modules || [])
    .map((m) => [String(m.id), sorted(d.moduleAccess?.[m.id])])
    .filter(([, ids]) => ids.length);
  return {
    profile: JSON.stringify([
      d.fullName || '',
      d.email || '',
      d.phone || '',
      d.designation || '',
      d.systemRole || '',
      d.reportingManagerId || '',
      d.shift || '',
      personalDetailsOf(d),
    ]),
    access: JSON.stringify([sorted(d.roleIds), ticked]),
    security: JSON.stringify([d.password || '', d.passwordConfirm || '', d.isActive !== false]),
  };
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
  // A notification about a manager who left opens Missing links, also when this page is already open.
  const location = useLocation();
  useEffect(() => {
    if (new URLSearchParams(location.search).get('tab') === 'check') setTab('check');
  }, [location.key, location.search]);
  const [gaps, setGaps] = useState(null);
  const [gapsError, setGapsError] = useState('');

  const [roles, setRoles] = useState([]);
  const [modules, setModules] = useState([]);

  const [users, setUsers] = useState([]);
  const [usersLoaded, setUsersLoaded] = useState(false);
  const [userQ, setUserQ] = useState('');
  const [userDraft, setUserDraft] = useState(EMPTY_USER);
  /** Last saved/loaded draft — the editor compares against it to show unsaved changes. */
  const [baselineDraft, setBaselineDraft] = useState(EMPTY_USER);
  const [editorTab, setEditorTab] = useState('profile');
  const [editingUserId, setEditingUserId] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);
  const [designations, setDesignations] = useState([]);
  const [designationTemplates, setDesignationTemplates] = useState({});

  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleteUserConfirm, setDeleteUserConfirm] = useState(false);
  const [emailConfirm, setEmailConfirm] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const usersLoadSeq = useRef(0);
  const skipDraftSyncRef = useRef(false);
  const syncedUserIdRef = useRef('');

  const editingUser = useMemo(
    () => users.find((u) => String(u.id) === String(editingUserId)) || null,
    [users, editingUserId]
  );

  const replaceDraft = (next) => {
    setUserDraft(next);
    setBaselineDraft(next);
  };

  const dirtyTabs = useMemo(() => {
    const now = draftFingerprints(userDraft, modules);
    const was = draftFingerprints(baselineDraft, modules);
    return {
      profile: now.profile !== was.profile,
      access: now.access !== was.access,
      security: now.security !== was.security,
    };
  }, [userDraft, baselineDraft, modules]);
  const isDirty = dirtyTabs.profile || dirtyTabs.access || dirtyTabs.security;

  /** Ask before an action would throw away unsaved edits. */
  const confirmDiscard = () => {
    if (!isDirty) return true;
    const who = creatingUser ? 'the new person' : editingUser?.fullName || editingUser?.email || 'this person';
    return window.confirm(`Discard unsaved changes to ${who}?`);
  };

  useEffect(() => {
    if (!isDirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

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
      })
      .finally(() => {
        if (seq === usersLoadSeq.current) setUsersLoaded(true);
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
      replaceDraft(EMPTY_USER);
      return;
    }
    // Wait for the permission catalog so View/Edit/Request toggles hydrate correctly.
    if (!modules.length) return;

    const user = users.find((u) => String(u.id) === String(editingUserId));
    if (!user) return;

    const userKey = draftSyncKey(editingUserId, modules, roles);
    if (syncedUserIdRef.current === userKey) return;

    syncedUserIdRef.current = userKey;
    replaceDraft(buildUserDraftFromRecord(user, modules, roles));
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    if (!confirmDiscard()) return;
    setTab('users');
    setEditorTab('profile');
    setCreatingUser(true);
    setEditingUserId('');
    syncedUserIdRef.current = '';
    replaceDraft({ ...EMPTY_USER });
    setMsg('');
    setError('');
  };

  const cancelUserForm = () => {
    setCreatingUser(false);
    syncedUserIdRef.current = '';
    setEditingUserId(users[0]?.id || '');
    replaceDraft(EMPTY_USER);
  };

  const discardChanges = () => {
    setUserDraft(baselineDraft);
    setError('');
  };

  const selectPerson = (userId) => {
    const id = String(userId || '');
    if (!id) return false;
    if (!creatingUser && String(editingUserId) === id) return true;
    if (!confirmDiscard()) return false;
    setCreatingUser(false);
    syncedUserIdRef.current = '';
    setEditingUserId(id);
    setMsg('');
    setError('');
    return true;
  };

  const openPersonFromHierarchy = (userId) => {
    if (!userId) return;
    if (selectPerson(userId)) setTab('users');
  };

  // Again whenever people are saved or the list is opened, so what was just fixed is gone.
  useEffect(() => {
    if (!canViewUsers) return undefined;
    let current = true;
    api('/users/access-gaps')
      .then((r) => { if (current) { setGaps(r?.data?.programs ? r.data : null); setGapsError(''); } })
      .catch((e) => { if (current) setGapsError(e.message); });
    return () => { current = false; };
  }, [canViewUsers, users, tab]);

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

  const newEmail = userDraft.email.trim().toLowerCase();
  const emailChanged = !creatingUser && Boolean(editingUser) && newEmail !== String(editingUser.email || '').trim().toLowerCase();

  const saveUser = async (e, { emailConfirmed = false } = {}) => {
    e?.preventDefault();
    if (!canWrite) return;
    if (!userDraft.fullName.trim()) {
      setEditorTab('profile');
      setError('Full name is required');
      return;
    }
    if ((creatingUser || emailChanged) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userDraft.email.trim())) {
      setEditorTab('profile');
      setError('Enter a valid email address');
      return;
    }
    const previousPermissions = creatingUser
      ? []
      : editingUser?.permissions || editingUser?.grantedPermissions || [];
    const access = resolveAccessPayload(userDraft, modules, roles, previousPermissions);
    if (!access) {
      setEditorTab('access');
      setError('Assign at least one access option in the Access tab');
      return;
    }
    const pwd = userDraft.password.trim();
    if (creatingUser || pwd) {
      if (pwd.length < 12) {
        setEditorTab('security');
        setError('Password must be at least 12 characters');
        return;
      }
      if (pwd !== userDraft.passwordConfirm) {
        setEditorTab('security');
        setError('Password and confirmation do not match');
        return;
      }
    }
    if (emailChanged && !emailConfirmed) {
      setError('');
      setEmailConfirm(true);
      return;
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
            shift: userDraft.shift,
            ...personalDetailsOf(userDraft),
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
        replaceDraft(buildUserDraftFromRecord(data, modules, roles));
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
          shift: userDraft.shift,
          ...personalDetailsOf(userDraft),
          roleIds: access.roleIds,
          grantedPermissions: access.grantedPermissions,
          isActive: userDraft.isActive,
        };
        if (emailChanged) body.email = newEmail;
        if (pwd) body.password = pwd;
        const { data } = await api(`/users/${editingUserId}`, { method: 'PATCH', body });
        skipDraftSyncRef.current = true;
        syncedUserIdRef.current = draftSyncKey(data.id, modules, roles);
        setUsers((prev) => mergeUserRecord(prev, data));
        replaceDraft(buildUserDraftFromRecord(data, modules, roles));
        void loadUsers();
        if (emailChanged && String(me?.id || me?._id) === String(data.id)) await refreshMe?.();
        const blocked = wasActive && data.isActive === false;
        const unblocked = !wasActive && data.isActive !== false;
        setMsg(
          pwd
            ? 'Password and access saved. Use the new password on next sign-in.'
            : emailChanged
              ? `Changes saved. They now sign in with ${data.email}.`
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
      setEmailConfirm(false);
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
      replaceDraft(EMPTY_USER);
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
          Each module is set on its own. Nothing ticked: no access. <strong>Request</strong>: can ask for
          it in Request One without opening the module. <strong>View</strong>: read only.{' '}
          <strong>Edit</strong>: view and change. Deleting stays with Super Admins.
          Request on the Request One row covers every kind of request.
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
        <div className="rp-matrix-wrap" data-no-mobile-cards>
          <table className="rp-matrix">
            <caption className="sr-only">Module access for {userDraft.fullName || 'this person'}</caption>
            <thead>
              <tr>
                <th scope="col" className="rp-matrix__module-col">Module</th>
                {MATRIX_COLUMNS.map((col) => (
                  <th scope="col" key={col.id} className="rp-matrix__check-col">
                    {col.label}
                  </th>
                ))}
                <th scope="col" className="rp-matrix__more-col">More</th>
              </tr>
            </thead>
            <tbody>
              {adminRole && (
                <tr className={`rp-matrix__admin ${hasAdmin ? 'is-active' : ''}`}>
                  <th scope="row">
                    <strong>Admin all Access</strong>
                    <span className="muted">
                      Full, unrestricted administrative privilege across all {modules.length} modules
                    </span>
                  </th>
                  <td colSpan={MATRIX_COLUMNS.length + 1}>
                    <label className={`access-toggle ${hasAdmin ? 'is-on' : ''}`}>
                      <input
                        type="checkbox"
                        checked={hasAdmin}
                        disabled={!canWrite || !canGrantAdmin}
                        onChange={() => toggleUserRole(adminRoleId)}
                      />
                      Admin
                    </label>
                  </td>
                </tr>
              )}
              {modules.map((m) => {
                const moduleTiers = tiersForModule(m);
                if (!moduleTiers.length) return null;
                const tierGroups = tierGroupsForModule(m);
                const accessGroup = tierGroups.find((group) => group.id === 'access');
                const processGroup = tierGroups.find((group) => group.id === 'process');
                const accessTiers = accessGroup?.tiers || moduleTiers;
                const extraTiers = accessTiers.filter((tier) => !MATRIX_COLUMN_IDS.has(tier.id));
                const moduleActive = hasAnyModuleAccess({ [m.id]: userDraft.moduleAccess[m.id] });
                const allOn = tierIsOnInMatrix(m, { id: 'all' }, userDraft.moduleAccess);
                const rowClass = `${hasAdmin ? 'is-muted' : ''} ${moduleActive || allOn ? 'is-active' : ''}`;
                const tierInput = (tier) => (
                  <input
                    type="checkbox"
                    checked={tierIsOnInMatrix(m, tier, userDraft.moduleAccess)}
                    disabled={!canWrite || hasAdmin}
                    onChange={() => toggleModuleTier(m, tier)}
                    aria-label={
                      tier.id === 'all' ? `All access for ${m.label}` : `${tier.label} access for ${m.label}`
                    }
                  />
                );
                return (
                  <Fragment key={m.id}>
                    <tr className={`rp-matrix__row ${processGroup ? 'has-inbox' : ''} ${rowClass}`}>
                      <th scope="row">
                        <strong>{m.label}</strong>
                        <span className="muted">{m.description}</span>
                      </th>
                      {MATRIX_COLUMNS.map((col) => {
                        const tier = accessTiers.find((t) => t.id === col.id);
                        if (!tier) {
                          return (
                            <td key={col.id} className="rp-matrix__cell is-empty">
                              <span aria-hidden="true">—</span>
                            </td>
                          );
                        }
                        const on = tierIsOnInMatrix(m, tier, userDraft.moduleAccess);
                        return (
                          <td key={col.id} className="rp-matrix__cell">
                            <label
                              className={`rp-matrix-check ${tier.id === 'all' ? 'rp-matrix-check--all' : ''} ${on ? 'is-on' : ''}`}
                              title={
                                tier.id === 'all'
                                  ? `Select every access level for ${m.label}`
                                  : `${tier.label} access for ${m.label}`
                              }
                            >
                              {tierInput(tier)}
                              <span className="rp-matrix-check__text">{tier.label}</span>
                            </label>
                          </td>
                        );
                      })}
                      <td className="rp-matrix__more">
                        {extraTiers.length ? (
                          <div className="rp-matrix__extras">
                            {extraTiers.map((tier) => {
                              const on = tierIsOnInMatrix(m, tier, userDraft.moduleAccess);
                              return (
                                <label
                                  key={`${m.id}-${tier.id}`}
                                  className={`access-toggle ${on ? 'is-on' : ''}`}
                                  title={`${tier.label} access for ${m.label}`}
                                >
                                  {tierInput(tier)}
                                  {tier.label}
                                </label>
                              );
                            })}
                          </div>
                        ) : (
                          <span className="rp-matrix__none" aria-hidden="true">—</span>
                        )}
                      </td>
                    </tr>
                    {processGroup ? (
                      <tr className={`rp-matrix__inbox-row ${rowClass}`}>
                        <td colSpan={MATRIX_COLUMNS.length + 2}>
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
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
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
              <Plus size={16} aria-hidden="true" />
              New person
            </button>
          )}
        </>
      }
    >
      <div className="page-tabs" role="tablist" aria-label="Access Control sections">
        <button
          type="button"
          role="tab"
          className={`page-tab ${tab === 'users' ? 'is-active' : ''}`}
          aria-selected={tab === 'users'}
          onClick={() => setTab('users')}
        >
          People <span className="page-tab-count">{users.length}</span>
        </button>
        {canViewUsers && (
          <button
            type="button"
            role="tab"
            className={`page-tab ${tab === 'hierarchy' ? 'is-active' : ''}`}
            aria-selected={tab === 'hierarchy'}
            onClick={() => setTab('hierarchy')}
          >
            Org hierarchy
          </button>
        )}
        {canViewUsers && (
          <button
            type="button"
            role="tab"
            className={`page-tab ${tab === 'check' ? 'is-active' : ''}`}
            aria-selected={tab === 'check'}
            onClick={() => setTab('check')}
          >
            Missing links {gaps?.total > 0 && <span className="page-tab-count">{gaps.total}</span>}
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
                    onClick={() => selectPerson(u.id)}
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
                <p className="muted rp-empty" role="status">
                  {!usersLoaded ? 'Loading people…' : users.length ? 'No one matches this search.' : 'No people registered yet.'}
                </p>
              )}
            </div>
          </aside>

          <form className="card rp-panel rp-panel--editor" onSubmit={saveUser} autoComplete="off" noValidate>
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

                <div className="rp-editor-tabs" role="tablist" aria-label="Person details sections">
                  {EDITOR_TABS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      id={`rp-editor-tab-${t.id}`}
                      aria-selected={editorTab === t.id}
                      aria-controls={`rp-editor-panel-${t.id}`}
                      className={`rp-editor-tab ${editorTab === t.id ? 'is-active' : ''}`}
                      onClick={() => setEditorTab(t.id)}
                    >
                      {t.label}
                      {dirtyTabs[t.id] ? (
                        <span className="rp-editor-tab__dot" title="Unsaved changes">
                          <span className="sr-only">(unsaved changes)</span>
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>

                {editorTab === 'profile' && (
                <section
                  className="rp-section"
                  role="tabpanel"
                  id="rp-editor-panel-profile"
                  aria-labelledby="rp-editor-tab-profile"
                >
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
                      <label htmlFor="user-full-name">Full name *</label>
                      <input
                        id="user-full-name"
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
                      <label htmlFor="user-email">Email *</label>
                      <input
                        id="user-email"
                        className="field-input"
                        required
                        type="email"
                        value={userDraft.email}
                        disabled={!canWrite}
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
                      <label htmlFor="user-phone">Phone</label>
                      <input
                        id="user-phone"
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
                    <div className="field">
                      <label htmlFor="user-shift">Shift starts</label>
                      <AdaptiveSelect
                        id="user-shift"
                        aria-label="Shift starts"
                        value={userDraft.shift}
                        disabled={!canWrite}
                        placeholder="Not set"
                        onChange={(e) => setUserDraft((prev) => ({ ...prev, shift: e.target.value }))}
                      >
                        <option value="">Not set</option>
                        {SHIFT_STARTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                      </AdaptiveSelect>
                    </div>
                    <PersonalDetailFields
                      value={userDraft}
                      paused={creatingUser ? '' : editingUser?.greetingsPaused}
                      disabled={!canWrite}
                      onChange={(patch) => setUserDraft((prev) => ({ ...prev, ...patch }))}
                    />
                  </FormGrid>
                </section>
                )}

                {editorTab === 'security' && (
                <div role="tabpanel" id="rp-editor-panel-security" aria-labelledby="rp-editor-tab-security">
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
                            ? 'Active account permitted to authenticate and access authorized TYLO One features.'
                            : 'Deactivated account. User is prohibited from signing in until re-enabled.'}
                        </em>
                      </span>
                    </label>
                  </section>
                )}
                </div>
                )}

                {editorTab === 'access' && (
                  <div role="tabpanel" id="rp-editor-panel-access" aria-labelledby="rp-editor-tab-access">
                    {renderUserAccessGrid()}
                  </div>
                )}

                {canWrite && (
                  <div className={`rp-actions rp-actions--sticky ${isDirty ? 'is-dirty' : ''}`}>
                    {!creatingUser &&
                      editingUserId &&
                      String(editingUserId) !== String(me?.id || me?._id) &&
                      canDelete && (
                        <button
                          className="btn secondary rp-actions__delete"
                          type="button"
                          disabled={busy}
                          onClick={removeUser}
                        >
                          Delete
                        </button>
                      )}
                    <span className="rp-actions__status" role="status" aria-live="polite">
                      {isDirty ? 'Unsaved changes' : creatingUser ? '' : 'No unsaved changes'}
                    </span>
                    {creatingUser ? (
                      <button
                        className="btn secondary"
                        type="button"
                        disabled={busy}
                        onClick={cancelUserForm}
                      >
                        Cancel
                      </button>
                    ) : (
                      <button
                        className="btn secondary"
                        type="button"
                        disabled={busy || !isDirty}
                        onClick={discardChanges}
                      >
                        Discard
                      </button>
                    )}
                    <button className="btn" type="submit" disabled={busy || (!creatingUser && !isDirty)}>
                      {busy
                        ? 'Saving…'
                        : creatingUser
                          ? 'Add person'
                          : 'Update'}
                    </button>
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
      {tab === 'check' && canViewUsers && (
        <AccessCheckPanel gaps={gaps} error={gapsError} onOpenPerson={openPersonFromHierarchy} />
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
      <ConfirmDialog
        open={emailConfirm}
        title="Change Sign-in Email"
        message={`${editingUser?.fullName || 'This person'} will sign in with the new email. Their password, access and records stay the same.`}
        confirmLabel="Change Email"
        confirmVariant="primary"
        loading={busy}
        onConfirm={() => saveUser(null, { emailConfirmed: true })}
        onCancel={() => setEmailConfirm(false)}
      >
        <dl className="rp-email-change">
          <dt>Old email</dt>
          <dd>{editingUser?.email}</dd>
          <dt>New email</dt>
          <dd>{newEmail}</dd>
        </dl>
        <p className="muted">Check the new address carefully: password reset links will go there. We will let both addresses know.</p>
      </ConfirmDialog>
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
