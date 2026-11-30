/** Port of components/TimetableSkeleton.jsx (same box sizes; shimmer as an opacity pulse). */
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { colors, shadows, weights } from '../theme';

function Box({ style }) {
  return <View style={[styles.box, style]} />;
}

export default function TimetableSkeleton({ rows = 5 }) {
  const o = useSharedValue(0.55);
  useEffect(() => {
    o.value = withRepeat(withTiming(1, { duration: 750 }), -1, true);
  }, [o]);
  const pulse = useAnimatedStyle(() => ({ opacity: o.value }));

  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading timetable schedule..." testID="timetable-skeleton" style={styles.grid}>
      <View style={styles.headRow}>
        <Text style={[styles.heading, { width: 88, borderRightWidth: 1, borderRightColor: colors.line }]}>Time</Text>
        <Text style={styles.heading}>Scheduled sessions</Text>
      </View>
      <Animated.View style={pulse}>
        {Array.from({ length: rows }).map((_, i) => (
          <View key={i} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.line }]}>
            <View style={styles.ruler}>
              <Box style={{ width: 65, height: 24 }} />
              <Box style={{ width: 45, height: 16, marginTop: 6 }} />
            </View>
            <View style={styles.cell}>
              <Box style={{ width: 140, height: 26 }} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 }}>
                <Box style={{ width: 32, height: 32, borderRadius: 16 }} />
                <Box style={{ width: 150, height: 16 }} />
              </View>
            </View>
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, backgroundColor: colors.cardWarm, ...shadows.card, marginRight: 6 },
  headRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line },
  heading: { paddingVertical: 9, paddingHorizontal: 12, color: colors.headingMuted, fontSize: 9.9, fontWeight: weights.heavy, letterSpacing: 1.3, textTransform: 'uppercase' },
  row: { flexDirection: 'row', minHeight: 120, opacity: 0.75 },
  ruler: { width: 88, padding: 12, justifyContent: 'center', borderRightWidth: 1, borderRightColor: colors.line, backgroundColor: colors.rulerBg },
  cell: { flex: 1, padding: 16, justifyContent: 'center', backgroundColor: colors.white },
  box: { backgroundColor: colors.skeletonA, borderRadius: 2 },
});
