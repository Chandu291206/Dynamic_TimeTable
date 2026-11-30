/**
 * React Query hooks replacing frontend/src/hooks/useTimetable.js / useWeeklyTimetable.js and the
 * per-page fetch effects. Status values mirror the web ('loading' | 'ready' | 'error' | 'notFound').
 */
import { useQuery } from '@tanstack/react-query';
import { getCRDashboard } from '../api/cr';
import { getFacultyDashboard } from '../api/faculty';
import { getClasses, getTimetable, getWeeklyTimetable } from '../api/public';
import { getDefaultClassId } from '../utils/defaultClass';
import { updateSettings } from '../utils/settings';

export const keys = {
  classes: ['classes'],
  daily: (classId, date) => ['timetable', String(classId), 'day', date],
  weekly: (classId, date) => ['timetable', String(classId), 'week', date],
  crDashboard: ['cr', 'dashboard'],
  facultyDashboard: ['faculty', 'dashboard'],
};

function isNotFound(error) {
  return error?.status === 404 || error?.code === 'CLASS_NOT_FOUND' || error?.message?.includes('(404)');
}

export function toStatus(query) {
  if (query.data !== undefined && !query.isError) return 'ready';
  if (query.data !== undefined && query.isError) return 'ready'; // keep showing cached data
  if (query.isError) return isNotFound(query.error) ? 'notFound' : 'error';
  return 'loading';
}

function markSynced() {
  updateSettings({ lastSyncAt: new Date().toISOString() });
}

export function useClasses() {
  return useQuery({
    queryKey: keys.classes,
    queryFn: async ({ signal }) => {
      const res = await getClasses({ signal });
      return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
    },
    meta: { persist: true },
    staleTime: 5 * 60 * 1000,
  });
}

/** Saved class queries are persisted for offline use. */
function persistFor(classId) {
  return String(getDefaultClassId() || '') === String(classId);
}

export function useDailyTimetable(classId, date, enabled = true) {
  return useQuery({
    queryKey: keys.daily(classId, date),
    enabled: Boolean(classId) && enabled,
    queryFn: async ({ signal }) => {
      const response = await getTimetable(classId, date, { signal });
      const data = response?.data?.slots ? response.data : response;
      if (persistFor(classId)) markSynced();
      return data;
    },
    meta: { persist: persistFor(classId) },
  });
}

export function useWeeklyTimetable(classId, date, enabled = true) {
  return useQuery({
    queryKey: keys.weekly(classId, date),
    enabled: Boolean(classId) && enabled,
    queryFn: async ({ signal }) => {
      const response = await getWeeklyTimetable(classId, date, { signal });
      if (persistFor(classId)) markSynced();
      return response?.data || response;
    },
    meta: { persist: persistFor(classId) },
  });
}

export function useCRDashboard(enabled = true) {
  return useQuery({
    queryKey: keys.crDashboard,
    enabled,
    queryFn: ({ signal }) => getCRDashboard({ signal }),
  });
}

export function useFacultyDashboard(enabled = true) {
  return useQuery({
    queryKey: keys.facultyDashboard,
    enabled,
    queryFn: async ({ signal }) => {
      const res = await getFacultyDashboard({ signal });
      markSynced();
      return res.data;
    },
    meta: { persist: true },
  });
}
