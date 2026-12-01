/** Port of admin/TimetableLogs.jsx (search + action-type filter; log rows as cards). */
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { getTimetableLogs } from '../api/admin';
import { SectionHeader } from '../components/Console';
import { PillTabs } from '../components/YearTabs';
import { Alert, Button, Kicker, ScheduleState, TextField } from '../components/ui';
import useFetchEffect from '../hooks/useFetchEffect';
import { colors, fonts, weights } from '../theme';
import { formatTimestamp } from '../utils/format';

export function actionBadge(action) {
  const norm = (action || '').toUpperCase();
  if (norm.includes('OVERWRITE') || norm.includes('OVERRIDE')) return { label: 'Overwrite', color: colors.logOverride, bg: colors.logOverrideBg };
  if (norm.includes('UPLOAD') || norm.includes('IMPORT')) return { label: 'Upload', color: colors.logUpload, bg: colors.logUploadBg };
  if (norm.includes('CREATE')) return { label: 'Created', color: colors.logCreate, bg: colors.logCreateBg };
  if (norm.includes('DELETE') || norm.includes('CLEAR')) return { label: 'Deleted', color: colors.logDelete, bg: colors.logDeleteBg };
  return { label: 'Updated', color: colors.logUpdate, bg: colors.logUpdateBg };
}

export function filterLogs(logs, filterAction, filterQuery) {
  return logs.filter((log) => {
    if (filterAction !== 'ALL') {
      const act = (log.action || '').toUpperCase();
      if (filterAction === 'OVERWRITE' && !act.includes('OVERRIDE') && !act.includes('OVERWRITE')) return false;
      if (filterAction === 'UPLOAD' && !act.includes('UPLOAD') && !act.includes('IMPORT')) return false;
      if (filterAction === 'SLOT' && !act.includes('SLOT')) return false;
      if (filterAction === 'CLEAR' && !act.includes('CLEAR') && !act.includes('DELETE')) return false;
    }
    if (filterQuery.trim()) {
      const q = filterQuery.toLowerCase();
      const text = [log.action, log.performedBy, log.year ? `year ${log.year}` : '', log.branch, log.section, log.day, log.date, log.details].filter(Boolean).join(' ').toLowerCase();
      return text.includes(q);
    }
    return true;
  });
}

const TABS = [
  { id: 'ALL', label: 'All Activities' },
  { id: 'OVERWRITE', label: 'Overwrites' },
  { id: 'UPLOAD', label: 'JSON Uploads' },
  { id: 'SLOT', label: 'Slot Edits' },
  { id: 'CLEAR', label: 'Cleared/Deleted' },
];

export default function TimetableLogs() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterQuery, setFilterQuery] = useState('');
  const [filterAction, setFilterAction] = useState('ALL');

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getTimetableLogs();
      setLogs(res.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load timetable change logs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFetchEffect(fetchLogs, [fetchLogs]);

  const filteredLogs = useMemo(() => filterLogs(logs, filterAction, filterQuery), [logs, filterAction, filterQuery]);

  return (
    <View testID="timetable-logs">
      <SectionHeader
        title="Timetable Audit & Modification Logs"
        subtitle="Complete chronological record of all timetable uploads, overwrites, slot updates, and deletions across academic years."
      >
        <Button variant="secondary" title={loading ? 'Refreshing…' : '↻ Refresh Logs'} onPress={fetchLogs} disabled={loading} />
      </SectionHeader>
      {error ? <Alert type="error">{error}</Alert> : null}

      <TextField value={filterQuery} onChangeText={setFilterQuery} placeholder="Search by class, user, subject, day..." accessibilityLabel="Filter logs" autoCapitalize="none" testID="logs-search" />
      <View style={{ marginBottom: 12 }}>
        <PillTabs tabs={TABS} value={filterAction} onChange={setFilterAction} testIDPrefix="logs-type" />
      </View>
      <Text style={styles.count}>
        <Text style={{ color: colors.saffronDark, fontWeight: weights.heavy }}>{filteredLogs.length}</Text> {filteredLogs.length === 1 ? 'record' : 'records'}
      </Text>

      {loading && logs.length === 0 ? (
        <ScheduleState variant="loading" message="Retrieving timetable modification logs…" />
      ) : filteredLogs.length === 0 ? (
        <View style={styles.empty}>
          <Kicker>No modifications found</Kicker>
          <Text style={styles.emptyTitle}>No timetable updates match your search filter.</Text>
          <Text style={styles.emptyText}>Changes will appear here automatically whenever any administrator or CR edits, uploads, or overrides timetable slots.</Text>
        </View>
      ) : (
        filteredLogs.map((log) => {
          const badge = actionBadge(log.action);
          const classTitle = [log.year ? `Year ${log.year}` : '', log.branch, log.section ? `Sec ${log.section}` : ''].filter(Boolean).join(' · ');
          return (
            <View key={log.id} style={styles.row} testID={`log-${log.id}`}>
              <View style={styles.rowTop}>
                <Text style={[styles.badge, { color: badge.color, backgroundColor: badge.bg, borderColor: badge.color }]}>{badge.label}</Text>
                <Text style={styles.ts}>{formatTimestamp(log.timestamp)}</Text>
              </View>
              <Text style={styles.classChip}>{classTitle || 'Global / General'}</Text>
              {log.day || log.date ? (
                <Text style={styles.meta}>
                  {[log.day, log.date].filter(Boolean).join(' · ')}
                </Text>
              ) : null}
              <Text style={styles.details}>{log.details || log.action}</Text>
              <Text style={styles.user}>👤 {log.performedBy || 'Admin'}</Text>
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  count: { color: colors.muted, fontSize: 13, marginBottom: 14 },
  empty: { padding: 24, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paperLight },
  emptyTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 20, fontWeight: weights.bold, marginBottom: 8 },
  emptyText: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  row: { padding: 14, marginBottom: 10, gap: 6, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  badge: { paddingVertical: 2, paddingHorizontal: 8, borderWidth: 1, borderRadius: 3, fontSize: 11, fontWeight: weights.heavy, textTransform: 'uppercase', letterSpacing: 0.6, overflow: 'hidden' },
  ts: { color: colors.muted, fontSize: 12, fontWeight: weights.semibold },
  classChip: { color: colors.ink, fontWeight: weights.heavy, fontSize: 14 },
  meta: { color: colors.muted, fontSize: 12.5 },
  details: { color: colors.ink, fontSize: 13.5, lineHeight: 19 },
  user: { color: '#4a5463', fontSize: 12.5, fontWeight: weights.bold },
});
