/** What Break Monitoring is for this person right now. Shared by the greeting and the menu. */
import { useSyncExternalStore } from 'react';
import { api } from '../../shared/api.js';

const OFF = { enabled: false, canManage: false, shifts: [], suggested: null };
let status = OFF;
const listeners = new Set();

function set(next) {
  status = next;
  listeners.forEach((listener) => listener());
}

export async function loadBreaksStatus() {
  const { data } = await api('/breaks/me');
  set({ ...OFF, ...data });
}

export const shiftDone = () => set({ ...status, shifts: [] });
export const clearBreaksStatus = () => set(OFF);

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useBreaksStatus = () => useSyncExternalStore(subscribe, () => status);
