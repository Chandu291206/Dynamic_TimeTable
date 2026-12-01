/**
 * Background schedule sync: keeps the saved class (or the faculty's schedule) fresh in the persisted
 * React Query cache — so it opens offline — then reschedules local reminders and refreshes the widget.
 * Runs on launch, on foreground, on login/logout and when the saved class or settings change.
 */
import { requestWidgetUpdate } from 'react-native-android-widget';
import { getFacultyDashboard } from '../api/faculty';
import { getTimetable, getWeeklyTimetable } from '../api/public';
import { keys } from '../hooks/queries';
import { getDefaultClassId } from '../utils/defaultClass';
import { mondayOfIso, shiftIsoDate, todayIsoIST } from '../utils/ist';
import { sessionsFromFaculty, sessionsFromWeekly } from '../utils/schedule';
import { getSettings, updateSettings } from '../utils/settings';
import NowNextWidget from '../widget/NowNextWidget';
import { WIDGET_NAME, saveWidgetSnapshot, widgetPropsFromSnapshot } from '../widget/widgetData';
import { rescheduleReminders } from './notifications';

const persist = { meta: { persist: true } };

async function fetchClassSchedule(queryClient, classId) {
  const today = todayIsoIST();
  const nextWeekRef = shiftIsoDate(mondayOfIso(today), 7);
  const [thisWeek, nextWeek] = await Promise.all([
    queryClient.fetchQuery({
      queryKey: keys.weekly(classId, today),
      queryFn: async () => {
        const r = await getWeeklyTimetable(classId, today);
        return r?.data || r;
      },
      staleTime: 60 * 1000,
      ...persist,
    }),
    queryClient.fetchQuery({
      queryKey: keys.weekly(classId, nextWeekRef),
      queryFn: async () => {
        const r = await getWeeklyTimetable(classId, nextWeekRef);
        return r?.data || r;
      },
      staleTime: 60 * 1000,
      ...persist,
    }),
    // Today's day view too, so the timetable screen opens offline in its default mode.
    queryClient
      .fetchQuery({
        queryKey: keys.daily(classId, today),
        queryFn: async () => {
          const r = await getTimetable(classId, today);
          return r?.data?.slots ? r.data : r;
        },
        staleTime: 60 * 1000,
        ...persist,
      })
      .catch(() => null),
  ]);
  return {
    label: thisWeek?.class?.label || 'My class',
    link: `griettimetable://timetable/${classId}`,
    sessions: sessionsFromWeekly(thisWeek, nextWeek).filter((s) => s.date >= today),
  };
}

async function fetchFacultySchedule(queryClient) {
  const data = await queryClient.fetchQuery({
    queryKey: keys.facultyDashboard,
    queryFn: async () => (await getFacultyDashboard()).data,
    staleTime: 60 * 1000,
    ...persist,
  });
  return {
    label: data?.faculty?.name || 'My schedule',
    link: 'griettimetable://faculty/dashboard',
    sessions: sessionsFromFaculty(data),
  };
}

export async function refreshWidget(snapshot) {
  try {
    await requestWidgetUpdate({
      widgetName: WIDGET_NAME,
      renderWidget: () => <NowNextWidget {...widgetPropsFromSnapshot(snapshot)} />,
      widgetNotFound: () => {},
    });
  } catch {
    // widget not supported / not placed
  }
}

let inFlight = null;
const SYNC_TIMEOUT_MS = 90 * 1000;

/** Returns the snapshot used (or null when there is nothing to show). Never throws, never wedges. */
export function syncSchedules(queryClient, user) {
  if (inFlight) return inFlight;
  const run = (async () => {
    let snapshot = null;
    try {
      const classId = getDefaultClassId();
      if (user?.role === 'FACULTY') snapshot = await fetchFacultySchedule(queryClient);
      else if (classId) snapshot = await fetchClassSchedule(queryClient, classId);
      if (snapshot) updateSettings({ lastSyncAt: new Date().toISOString() });
    } catch {
      snapshot = null; // offline: keep the previous widget snapshot and reminders
      return null;
    }
    const settings = getSettings();
    await saveWidgetSnapshot(snapshot || {});
    await refreshWidget(snapshot);
    await rescheduleReminders(snapshot?.sessions || [], settings.remindersEnabled, snapshot?.link || null);
    return snapshot;
  })();
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), SYNC_TIMEOUT_MS));
  inFlight = Promise.race([run, timeout]).finally(() => {
    inFlight = null;
  });
  return inFlight;
}
