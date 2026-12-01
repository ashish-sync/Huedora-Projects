import { useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import AdaptiveSelect from '../../../components/ui/AdaptiveSelect.jsx';
import { NAV } from '../../../shared/labels.js';
import { useCampOpsAuth } from '../useCampOpsAuth.js';

const CREATE_MODES = [
  {
    id: 'paste',
    to: '/camp-one/communications/paste',
    label: NAV.CAMP_CREATE_MANUAL_PASTE,
    permission: (hasPermission) => hasPermission('communications:read'),
  },
  {
    id: 'email',
    to: '/camp-one/communications/email',
    label: NAV.CAMP_CREATE_EMAIL,
    permission: (hasPermission) => hasPermission('communications:read'),
  },
  {
    id: 'upload',
    to: '/camp-one/communications/upload',
    label: NAV.CAMP_CREATE_UPLOAD,
    permission: (hasPermission) => hasPermission('import:create') || hasPermission('import:execute'),
  },
  {
    id: 'download',
    to: '/camp-one/communications/download',
    label: NAV.CAMP_CREATE_DOWNLOAD,
    permission: (hasPermission) => hasPermission('camps:read'),
  },
];

function modeIdFromPath(pathname) {
  if (pathname.includes('/communications/email')) return 'email';
  if (pathname.includes('/communications/upload')) return 'upload';
  if (pathname.includes('/communications/download')) return 'download';
  return 'paste';
}

export function CampCreateModeSelect({ compact = true }) {
  const { hasPermission } = useCampOpsAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const modes = useMemo(
    () => CREATE_MODES.filter((mode) => mode.permission(hasPermission)),
    [hasPermission],
  );

  if (modes.length === 0) return null;

  const activeId = modeIdFromPath(pathname);
  const value = modes.some((mode) => mode.id === activeId) ? activeId : modes[0].id;

  return (
    <label
      className={[
        'camp-working-stage-field',
        'camp-create-mode-field',
        compact ? 'camp-working-stage-field--compact' : '',
      ].filter(Boolean).join(' ')}
    >
      {compact ? null : <span className="camp-working-stage-label">Create mode</span>}
      <AdaptiveSelect
        className="camp-working-stage-select camp-create-mode-select tylo-select"
        threshold={10}
        value={value}
        onChange={(event) => {
          const next = modes.find((mode) => mode.id === event.target.value);
          if (next) navigate(next.to);
        }}
        aria-label="Select create camps mode"
      >
        {modes.map((mode) => (
          <option key={mode.id} value={mode.id}>
            {mode.label}
          </option>
        ))}
      </AdaptiveSelect>
    </label>
  );
}
