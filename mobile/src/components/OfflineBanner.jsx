/**
 * "Offline · last updated <time>" banner shown under the header while there is no connection.
 * The time is the last successful timetable sync (settings.lastSyncAt).
 */
import { onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, weights } from '../theme';
import { formatTimestamp } from '../utils/format';
import { useSettings } from '../utils/settings';

export function useIsOnline() {
  return useSyncExternalStore(
    (cb) => onlineManager.subscribe(cb),
    () => onlineManager.isOnline(),
    () => true
  );
}

export default function OfflineBanner() {
  const online = useIsOnline();
  const { lastSyncAt } = useSettings();
  if (online) return null;
  return (
    <View style={styles.banner} accessibilityRole="alert" testID="offline-banner">
      <Text style={styles.text}>
        Offline · {lastSyncAt ? `last updated ${formatTimestamp(lastSyncAt)}` : 'showing saved data'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { backgroundColor: colors.ink, paddingVertical: 7, paddingHorizontal: 14 },
  text: { color: colors.paperLight, fontSize: 12.5, fontWeight: weights.bold, letterSpacing: 0.3 },
});
