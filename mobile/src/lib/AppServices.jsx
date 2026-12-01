/**
 * Headless component mounted once under the providers. Wires background services:
 *  - push registration (saved class + signed-in user) whenever session / saved class / setting changes
 *  - schedule sync → offline cache, local reminders, widget (launch, foreground, changes, every 15 min)
 *  - notification taps → deep link into the app
 */
import { useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { getDefaultClassId, subscribeDefaultClass } from '../utils/defaultClass';
import { useSettings } from '../utils/settings';
import useAuth from './auth';
import { configureNotifications, pathFromNotification, syncPushRegistration } from './notifications';
import { syncSchedules } from './sync';

const RESYNC_MS = 15 * 60 * 1000;

export default function AppServices() {
  const queryClient = useQueryClient();
  const { user, loading } = useAuth();
  const settings = useSettings();
  const classId = useSyncExternalStore(subscribeDefaultClass, getDefaultClassId, getDefaultClassId);
  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    configureNotifications();
  }, []);

  // Push registration follows the session, saved class and toggle.
  useEffect(() => {
    if (loading) return;
    syncPushRegistration({ enabled: settings.pushEnabled, classId });
  }, [loading, user?.id, classId, settings.pushEnabled]);

  // Schedule sync on relevant changes.
  useEffect(() => {
    if (loading) return;
    syncSchedules(queryClient, user);
  }, [loading, user, classId, settings.remindersEnabled, queryClient]);

  // Foreground + periodic resync.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncSchedules(queryClient, userRef.current);
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') syncSchedules(queryClient, userRef.current);
    }, RESYNC_MS);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [queryClient]);

  // Notification taps (cold start + while running).
  useEffect(() => {
    let handled = null;
    const open = (response) => {
      const id = response?.notification?.request?.identifier;
      if (!response || id === handled) return;
      handled = id;
      const path = pathFromNotification(response);
      if (path) router.push(path);
    };
    Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, []);

  return null;
}
