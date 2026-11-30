/**
 * Port of components/cr/OverrideList.jsx. Delete is confirmed once, by the dashboard's ConfirmDialog
 * (the web additionally calls window.confirm first — see NOTES.md B3).
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, shadows, weights } from '../../theme';
import { formatDateList } from '../../utils/format';
import { Badge, ScheduleState } from '../ui';

export default function OverrideList({ overrides = [], loading = false, onDelete }) {
  if (loading) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>Upcoming Overrides</Text>
        <ScheduleState variant="loading" message="Loading upcoming class overrides…" />
      </View>
    );
  }

  return (
    <View style={styles.card} testID="override-list">
      <View style={styles.header}>
        <Text style={styles.title}>Upcoming Overrides</Text>
        <Badge>{`${overrides.length} scheduled`}</Badge>
      </View>

      {overrides.length === 0 ? (
        <View style={styles.empty}>
          <Text style={{ fontSize: 35, marginBottom: 10 }}>📅</Text>
          <Text style={styles.emptyTitle}>No upcoming overrides</Text>
          <Text style={styles.emptyText}>Your class is currently following the regular recurring timetable with no overrides applied for the next 7 days.</Text>
        </View>
      ) : (
        <View style={{ gap: 14 }}>
          {overrides.map((override) => {
            const timeString = `${override.startTime} – ${override.endTime}`;
            const dateDisplay = formatDateList(override.date);
            return (
              <View key={override.id} style={styles.item} testID={`override-item-${override.id}`}>
                <View style={styles.itemTop}>
                  <Badge kind="override">Override</Badge>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.date}>{dateDisplay}</Text>
                    <Text style={styles.time}>{timeString}</Text>
                  </View>
                  {onDelete ? (
                    <Pressable
                      testID={`delete-override-${override.id}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete override for ${dateDisplay} ${timeString}`}
                      onPress={() => onDelete(override.id)}
                      style={({ pressed }) => [styles.delete, pressed && { backgroundColor: '#c93b2b' }]}
                    >
                      {({ pressed }) => <Text style={[styles.deleteText, pressed && { color: colors.white }]}>Delete</Text>}
                    </Pressable>
                  ) : null}
                </View>
                <View style={styles.details}>
                  <Text style={styles.subject}>{override.subject?.name || '---'}</Text>
                  <Text style={styles.faculty}>Faculty: {override.faculty?.name || 'TBA'}</Text>
                  {override.batchBFaculty ? <Text style={styles.faculty}>Batch B: {override.batchBFaculty.name}</Text> : null}
                  {override.room ? <Text style={styles.faculty}>Room: {override.room}</Text> : null}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 22, borderWidth: 1, borderColor: colors.panelBorder, borderTopWidth: 5, borderTopColor: colors.saffronDark, backgroundColor: colors.paperLight, ...shadows.placeholder, marginRight: 8 },
  header: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, paddingBottom: 18, borderBottomWidth: 1, borderBottomColor: colors.line, marginBottom: 22 },
  title: { color: colors.ink, fontFamily: fonts.display, fontSize: 26, fontWeight: weights.bold, letterSpacing: -1, lineHeight: 28, flexShrink: 1 },
  empty: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 12 },
  emptyTitle: { marginBottom: 8, color: colors.ink, fontFamily: fonts.display, fontSize: 21.6, fontWeight: weights.bold },
  emptyText: { color: colors.muted, fontSize: 14, lineHeight: 22.4, textAlign: 'center' },
  item: { padding: 16, borderWidth: 1, borderColor: colors.line, borderLeftWidth: 4, borderLeftColor: colors.saffron, backgroundColor: colors.inputBg, gap: 10 },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  date: { color: colors.ink, fontSize: 14.7, fontWeight: weights.heavy },
  time: { color: colors.saffronDark, fontSize: 12.5, fontWeight: weights.bold },
  details: { gap: 3 },
  subject: { color: colors.ink, fontFamily: fonts.display, fontSize: 18.4, fontWeight: weights.bold, lineHeight: 20 },
  faculty: { color: colors.muted, fontSize: 12.5, fontWeight: weights.semibold },
  delete: { paddingVertical: 6, paddingHorizontal: 12, borderWidth: 1, borderColor: '#c93b2b', borderRadius: 2 },
  deleteText: { color: '#c93b2b', fontSize: 12, fontWeight: weights.bold },
});
