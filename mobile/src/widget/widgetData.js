/**
 * The widget renders from a snapshot the app writes after every sync (AsyncStorage), so it works
 * without network and without the JS app being open. Now/next is recomputed at render time (IST).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { nowNextFromSessions, relativeDayLabel } from '../utils/schedule';

export const WIDGET_KEY = 'tt_widget_snapshot_v1';
export const WIDGET_NAME = 'NowNext';

/** snapshot: { label, link, sessions, updatedAt } */
export async function saveWidgetSnapshot(snapshot) {
  try {
    await AsyncStorage.setItem(WIDGET_KEY, JSON.stringify({ ...snapshot, updatedAt: new Date().toISOString() }));
  } catch {
    // ignore
  }
}

export async function loadWidgetSnapshot() {
  try {
    const raw = await AsyncStorage.getItem(WIDGET_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Props for <NowNextWidget/> from a snapshot. */
export function widgetPropsFromSnapshot(snapshot, now = new Date()) {
  if (!snapshot || !snapshot.label) {
    return { label: 'GRIET Timetable', link: 'griettimetable://timetables', empty: 'Open the app and mark a class as default (★) to see your current and next period here.' };
  }
  const { current, next, today } = nowNextFromSessions(snapshot.sessions || [], now);
  if (!current && !next) {
    return { label: snapshot.label, link: snapshot.link, empty: 'No upcoming classes in the next week.' };
  }
  return { label: snapshot.label, link: snapshot.link, current, next, nextDayLabel: next && next.date !== today ? relativeDayLabel(next.date, today) : '' };
}
