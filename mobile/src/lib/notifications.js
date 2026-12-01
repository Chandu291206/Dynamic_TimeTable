/**
 * Push notifications (Expo Push Service) + local class reminders.
 *
 *  - Remote: the device's Expo push token is registered with POST /api/devices/register together with
 *    the saved class ("My class"); if signed in, the JWT links it to the user/faculty server-side.
 *  - Local: "Remind me 5 minutes before each class" schedules DATE-trigger notifications for the next
 *    week of the saved class (or the faculty's schedule); rescheduled after every sync.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
// AndroidImportance is re-exported via `export *` from NotificationChannelManager.types; import/namespace can't see it.
/* eslint-disable import/namespace */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { registerDevice, unregisterDevice } from '../api/devices';
import { reminderSchedule } from '../utils/schedule';

const TOKEN_KEY = 'tt_push_token';
export const UPDATES_CHANNEL = 'timetable-updates';
export const REMINDER_CHANNEL = 'class-reminders';
const REMINDER_KIND = 'class-reminder';

let configured = false;
let pushStatus = { state: 'idle', message: '' };
const statusListeners = new Set();

function setStatus(state, message = '') {
  pushStatus = { state, message };
  statusListeners.forEach((fn) => fn(pushStatus));
}
export function getPushStatus() {
  return pushStatus;
}
export function subscribePushStatus(fn) {
  statusListeners.add(fn);
  return () => statusListeners.delete(fn);
}

export async function configureNotifications() {
  if (configured) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(UPDATES_CHANNEL, {
      name: 'Timetable updates',
      description: 'Overrides and newly published timetables for your class or schedule',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#C65C24',
    });
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
      name: 'Class reminders',
      description: '5 minutes before each class',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#C65C24',
    });
  }
}

// One shared request: concurrent requestPermissionsAsync calls (push + reminders on first launch)
// can leave one of them unresolved.
let permissionRequest = null;
async function ensurePermission() {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  if (!permissionRequest) {
    permissionRequest = Notifications.requestPermissionsAsync()
      .then((r) => r.granted)
      .catch(() => false)
      .finally(() => {
        permissionRequest = null;
      });
  }
  return permissionRequest;
}

function projectId() {
  return Constants.easConfig?.projectId || Constants.expoConfig?.extra?.eas?.projectId || null;
}

/** Register (or refresh) this device for push. Resolves to the token or null. Never throws. */
export async function syncPushRegistration({ enabled, classId }) {
  try {
    await configureNotifications();
    const stored = await AsyncStorage.getItem(TOKEN_KEY);
    if (!enabled) {
      if (stored) {
        await unregisterDevice(stored).catch(() => {});
        await AsyncStorage.removeItem(TOKEN_KEY);
      }
      setStatus('off', 'Push notifications are turned off.');
      return null;
    }
    if (!(await ensurePermission())) {
      setStatus('denied', 'Notification permission was denied. Enable it in Android settings.');
      return null;
    }
    const pid = projectId();
    if (!pid) {
      setStatus('unconfigured', 'Push is not configured for this build (missing EAS projectId). Local reminders still work.');
      return null;
    }
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: pid });
    if (stored && stored !== token) await unregisterDevice(stored).catch(() => {});
    await registerDevice({ token, platform: Platform.OS === 'ios' ? 'ios' : 'android', classId: classId ? Number(classId) : null });
    await AsyncStorage.setItem(TOKEN_KEY, token);
    setStatus('registered', classId ? 'Subscribed to changes for your saved class.' : 'Registered. Save a class to get its updates.');
    return token;
  } catch (err) {
    setStatus('error', err?.message || 'Could not register for push notifications.');
    return null;
  }
}

/** Replace all scheduled class reminders. Never throws. Returns the number scheduled. */
export async function rescheduleReminders(sessions, enabled, link = null) {
  try {
    await configureNotifications();
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled.filter((n) => n.content?.data?.kind === REMINDER_KIND).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
    );
    if (!enabled || !sessions?.length) return 0;
    if (!(await ensurePermission())) return 0;
    const plan = reminderSchedule(sessions, new Date(), { leadMinutes: 5 });
    for (const r of plan) {
      await Notifications.scheduleNotificationAsync({
        content: { title: r.title, body: r.body, data: { kind: REMINDER_KIND, url: link }, sound: 'default' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.fireAt, channelId: REMINDER_CHANNEL },
      });
    }
    return plan.length;
  } catch {
    return 0;
  }
}

/** Deep-link path carried in a notification's data (push: data.url; reminders: data.url). */
export function pathFromNotification(response) {
  const url = response?.notification?.request?.content?.data?.url;
  if (!url || typeof url !== 'string') return null;
  return url.replace(/^griettimetable:\/\//, '/');
}
