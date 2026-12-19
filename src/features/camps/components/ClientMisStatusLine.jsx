import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MODULE_PATH } from '../../../shared/moduleRoutes.js';
import { useAuth } from '../../../shared/auth.jsx';
import { clientMasterApi } from '../campOpsApi.js';

const STATUS_LABEL = { active: 'Active', paused: 'Paused' };

/** Says when this programme's client gets its MIS email. It is set up in Email Centre, so this is read-only. */
export default function ClientMisStatusLine({ recordId }) {
  const { can } = useAuth();
  const [schedules, setSchedules] = useState(null);

  useEffect(() => {
    if (!recordId) return undefined;
    let live = true;
    clientMasterApi
      .misSchedules(recordId)
      .then(({ data }) => live && setSchedules(data.data || []))
      // Only a note on this page: if it can't load, leave it out rather than show an error.
      .catch(() => live && setSchedules(null));
    return () => {
      live = false;
    };
  }, [recordId]);

  if (!schedules) return null;
  return (
    <p className="meta-text">
      <strong>Client MIS:</strong>{' '}
      {schedules.length
        ? schedules.map((s) => `${s.timing} (${STATUS_LABEL[s.status] || s.status})`).join('; ')
        : 'Not set up'}
      {can('*') ? <>{' '}<Link className="client-mis-link" to={`${MODULE_PATH.EMAIL_CENTRE}?tab=mis`}>{schedules.length ? 'View' : 'Set up'}</Link></> : null}
    </p>
  );
}
