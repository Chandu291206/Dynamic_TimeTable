/** Mobile-only Settings: saved class, notifications, reminders, API environment (dev builds), logout. */
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState, useSyncExternalStore } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { API_BASE_URL } from '../api/client';
import { AdminCard, ConsoleHeader, consoleStyles } from '../components/Console';
import Select from '../components/Select';
import { useToast } from '../components/Toast';
import { Badge, Button, PaperBackground } from '../components/ui';
import { useClasses } from '../hooks/queries';
import useAuth from '../lib/auth';
import { getPushStatus, subscribePushStatus } from '../lib/notifications';
import { syncSchedules } from '../lib/sync';
import { useQueryClient } from '@tanstack/react-query';
import { requestPinWidget } from 'react-native-android-widget';
import { WIDGET_NAME } from '../widget/widgetData';
import { colors, weights } from '../theme';
import { getDefaultClassId, setDefaultClassId, subscribeDefaultClass } from '../utils/defaultClass';
import { formatTimestamp } from '../utils/format';
import { updateSettings, useSettings } from '../utils/settings';

const IS_DEV_BUILD = __DEV__ || Constants.expoConfig?.extra?.appVariant === 'development';

function ToggleRow({ title, description, value, onValueChange, testID }) {
  return (
    <View style={styles.toggleRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.toggleTitle}>{title}</Text>
        <Text style={styles.toggleDesc}>{description}</Text>
      </View>
      <Switch testID={testID} value={value} onValueChange={onValueChange} trackColor={{ true: colors.saffron, false: '#cbbda8' }} thumbColor={colors.paperLight} accessibilityLabel={title} />
    </View>
  );
}

export default function SettingsScreen() {
  const settings = useSettings();
  const { user, logout } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const classes = useClasses();
  const classId = useSyncExternalStore(subscribeDefaultClass, getDefaultClassId, getDefaultClassId);
  const pushStatus = useSyncExternalStore(subscribePushStatus, getPushStatus, getPushStatus);
  const [syncing, setSyncing] = useState(false);

  const isFaculty = user?.role === 'FACULTY';

  const handleSync = async () => {
    setSyncing(true);
    const snap = await syncSchedules(queryClient, user);
    setSyncing(false);
    if (snap) toast.success('Timetable synced for offline use.');
    else toast.error(isFaculty || classId ? 'Sync failed. Check your connection.' : 'Save a class first.');
  };

  const handleLogout = async () => {
    await logout();
    toast.info('Signed out');
    router.replace('/');
  };

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground opacity={0.13} />
      <ScrollView contentContainerStyle={consoleStyles.page} testID="settings-screen">
        <ConsoleHeader admin={false} kicker="App preferences" title="Settings" />

        <AdminCard title="My class">
          <Text style={styles.help}>
            Your saved class opens automatically, works offline, appears on the home-screen widget and is the class you get notifications for.
            {isFaculty ? ' As a signed-in faculty member, reminders and the widget follow your own teaching schedule.' : ''}
          </Text>
          <Select
            testID="settings-class"
            label="Saved class"
            value={classId || ''}
            emptyOption="— No saved class —"
            onChange={(v) => setDefaultClassId(v || null)}
            options={(classes.data || []).map((c) => ({ value: c.id, label: c.label }))}
          />
          <Text style={styles.meta}>Last synced: {settings.lastSyncAt ? formatTimestamp(settings.lastSyncAt) : 'never'}</Text>
          <Button variant="secondary" title={syncing ? 'Syncing…' : '↻ Sync now'} onPress={handleSync} disabled={syncing} style={{ marginTop: 12 }} testID="sync-now" />
        </AdminCard>

        <AdminCard title="Notifications">
          <ToggleRow
            testID="toggle-push"
            title="Timetable change alerts"
            description={isFaculty ? 'Overrides affecting your classes and newly published timetables for your saved class.' : 'CR overrides and newly published timetables for your saved class.'}
            value={settings.pushEnabled}
            onValueChange={(v) => updateSettings({ pushEnabled: v })}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Badge kind={pushStatus.state === 'registered' ? 'activePill' : pushStatus.state === 'off' || pushStatus.state === 'idle' ? 'count' : 'inactivePill'}>
              {pushStatus.state}
            </Badge>
            <Text style={[styles.meta, { flex: 1 }]} testID="push-status">
              {pushStatus.message}
            </Text>
          </View>
          <ToggleRow
            testID="toggle-reminders"
            title="Remind me 5 minutes before each class"
            description={isFaculty ? 'Uses your teaching schedule.' : 'Uses your saved class timetable (including overrides).'}
            value={settings.remindersEnabled}
            onValueChange={(v) => updateSettings({ remindersEnabled: v })}
          />
        </AdminCard>

        <AdminCard title="Home-screen widget">
          <Text style={styles.help}>Shows the current and next period for your saved class (or your teaching schedule when signed in as faculty). Tap it to open the timetable.</Text>
          <Button
            variant="secondary"
            title="＋ Add widget to home screen"
            testID="add-widget"
            onPress={async () => {
              const ok = await requestPinWidget({ widgetName: WIDGET_NAME }).catch(() => false);
              if (!ok) toast.info('Long-press your home screen → Widgets → GRIET Timetables to add it.');
            }}
          />
        </AdminCard>

        {IS_DEV_BUILD ? (
          <AdminCard title="Developer">
            <Text style={styles.meta}>API environment</Text>
            <Text style={styles.mono} testID="api-url">
              {API_BASE_URL}
            </Text>
            <Text style={[styles.meta, { marginTop: 8 }]}>Build variant: {Constants.expoConfig?.extra?.appVariant || 'development'}</Text>
          </AdminCard>
        ) : null}

        <AdminCard title="Account">
          {user ? (
            <>
              <Text style={styles.help}>
                Signed in as <Text style={{ fontWeight: weights.heavy, color: colors.ink }}>{user.username}</Text> ({user.role})
              </Text>
              <Button title="Sign out" onPress={handleLogout} testID="settings-logout" />
            </>
          ) : (
            <Text style={styles.help}>You are browsing as a guest. Use CR Login or Faculty Login from the menu to sign in.</Text>
          )}
        </AdminCard>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  help: { color: colors.muted, fontSize: 14, lineHeight: 21, marginBottom: 14 },
  meta: { color: colors.muted, fontSize: 12.5 },
  mono: { color: colors.ink, fontFamily: 'monospace', fontSize: 13, marginTop: 4 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#efe8da', marginBottom: 8 },
  toggleTitle: { color: colors.ink, fontSize: 15, fontWeight: weights.heavy },
  toggleDesc: { color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },
});
