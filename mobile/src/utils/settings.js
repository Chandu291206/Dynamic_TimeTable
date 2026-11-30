/** Persisted app settings (Settings screen). */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

const KEY = 'tt_app_settings';

export const DEFAULT_SETTINGS = {
  pushEnabled: true, // push notifications for timetable changes (saved class / my faculty schedule)
  remindersEnabled: false, // local "5 minutes before each class" reminders
  lastSyncAt: null, // ISO timestamp of the last successful timetable sync
};

let state = { ...DEFAULT_SETTINGS };
const listeners = new Set();

export async function loadSettings() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) state = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    // keep defaults
  }
  listeners.forEach((fn) => fn());
  return state;
}

export function getSettings() {
  return state;
}

export async function updateSettings(patch) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
  return state;
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useSettings() {
  return useSyncExternalStore(subscribe, getSettings, getSettings);
}
