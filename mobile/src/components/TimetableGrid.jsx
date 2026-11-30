/**
 * Port of components/TimetableGrid.jsx — the day list (time ruler + cell per session).
 * Current-period highlighting uses IST and re-evaluates every minute while `isToday`.
 */
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, shadows, weights } from '../theme';
import { istMinutesNow } from '../utils/ist';
import { isSlotCurrent } from '../utils/timetable';
import TimetableCell from './TimetableCell';

/** IST minutes since midnight; re-renders every 30s while `active` (the "Now" badge stays live). */
export function useIstMinutes(active = true) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!active) return undefined;
    const interval = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(interval);
  }, [active]);
  return istMinutesNow();
}

export default function TimetableGrid({ slots, onOpen, isToday = false }) {
  const currentMinutes = useIstMinutes(isToday);

  return (
    <View style={styles.grid} accessibilityLabel="Class schedule" testID="timetable-grid">
      <View style={styles.headRow}>
        <Text style={[styles.heading, styles.rulerHeading]}>Time</Text>
        <Text style={[styles.heading, { flex: 1 }]}>Scheduled sessions</Text>
      </View>
      {slots.map((slot, index) => {
        const isCurrent = isToday && isSlotCurrent(slot, currentMinutes);
        return (
          <View key={`${slot.id}-${slot.startTime}-${index}`} style={[styles.row, index > 0 && styles.rowBorder, isCurrent && styles.rowCurrent]} testID={isCurrent ? 'current-row' : undefined}>
            <View style={styles.ruler}>
              <Text style={styles.rulerStart}>{slot.startTime}</Text>
              <Text style={styles.rulerEnd}>{slot.endTime}</Text>
              {isCurrent ? <View style={styles.liveDot} /> : null}
              <View style={styles.rulerKnob} />
            </View>
            <TimetableCell slot={slot} onOpen={onOpen} isCurrent={isCurrent} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, backgroundColor: colors.cardWarm, ...shadows.card, marginRight: 6 },
  headRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line },
  heading: { paddingVertical: 9, paddingHorizontal: 12, color: colors.headingMuted, fontSize: 9.9, fontWeight: weights.heavy, letterSpacing: 1.3, textTransform: 'uppercase' },
  rulerHeading: { width: 88, borderRightWidth: 1, borderRightColor: colors.line },
  row: { flexDirection: 'row', minHeight: 120 },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.line },
  rowCurrent: { backgroundColor: 'rgba(198,92,36,0.08)' },
  ruler: { width: 88, paddingVertical: 19, paddingHorizontal: 10, borderRightWidth: 1, borderRightColor: colors.line, backgroundColor: colors.rulerBg, gap: 5 },
  rulerStart: { color: colors.ink, fontFamily: fonts.display, fontSize: 16.8, fontWeight: weights.bold, lineHeight: 18 },
  rulerEnd: { color: colors.muted, fontSize: 11.5, fontWeight: weights.semibold },
  rulerKnob: { position: 'absolute', top: 24, right: -5, width: 9, height: 9, borderRadius: 5, borderWidth: 2, borderColor: colors.saffron, backgroundColor: colors.paper, zIndex: 2 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.saffron, marginTop: 4 },
});
