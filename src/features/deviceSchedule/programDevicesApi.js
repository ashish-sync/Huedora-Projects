import { api } from '../../shared/api.js';

const path = (clientMasterId) => `/device-schedule/programmes/${clientMasterId}/device-requirements`;

/** Device types a programme needs. Quantity is not asked for, so it is always 1. */
export const programDevicesApi = {
  async list(clientMasterId) {
    const { data } = await api(path(clientMasterId));
    return (data || []).map((row) => ({
      deviceMasterId: String(row.deviceMasterId),
      deviceMasterName: String(row.deviceMasterName || '').trim() || String(row.deviceMasterId),
      qty: 1,
      mandatory: row.mandatory !== false,
    }));
  },
  save: (clientMasterId, clientId, requirements) =>
    api(path(clientMasterId), { method: 'PUT', body: { clientId, requirements } }),
};
