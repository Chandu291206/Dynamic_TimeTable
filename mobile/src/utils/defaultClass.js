/**
 * Mirror of frontend/src/utils/defaultClass.js. The web uses localStorage (sync); RN uses AsyncStorage
 * (async) with an in-memory cache so screens can read the value synchronously after `loadDefaultClassId()`.
 * The saved class ("My class") also drives push subscriptions, reminders and the home-screen widget,
 * so changes are broadcast to subscribers.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const DEFAULT_CLASS_KEY = 'tt_default_class_id';
let cached = null;
let loaded = false;
const listeners = new Set();

export async function loadDefaultClassId() {
  try {
    cached = (await AsyncStorage.getItem(DEFAULT_CLASS_KEY)) || null;
  } catch {
    cached = null;
  }
  loaded = true;
  return cached;
}

export function getDefaultClassId() {
  return cached;
}

export function isDefaultClassLoaded() {
  return loaded;
}

export async function setDefaultClassId(classId) {
  cached = classId ? String(classId) : null;
  try {
    if (cached) await AsyncStorage.setItem(DEFAULT_CLASS_KEY, cached);
    else await AsyncStorage.removeItem(DEFAULT_CLASS_KEY);
  } catch {
    // Ignore storage errors (same as web)
  }
  listeners.forEach((fn) => fn(cached));
}

export async function clearDefaultClassId() {
  return setDefaultClassId(null);
}

export function subscribeDefaultClass(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
