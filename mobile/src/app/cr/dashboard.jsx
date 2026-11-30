/** Port of pages/CRDashboard.jsx. */
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { deleteCROverride } from '../../api/cr';
import ConfirmDialog from '../../components/ConfirmDialog';
import OverrideForm from '../../components/cr/OverrideForm';
import OverrideList from '../../components/cr/OverrideList';
import FacultyDetailsSheet from '../../components/FacultyDetailsSheet';
import TimetableGrid from '../../components/TimetableGrid';
import { useToast } from '../../components/Toast';
import { Button, Kicker, PaperBackground, ScheduleState } from '../../components/ui';
import { keys, useCRDashboard } from '../../hooks/queries';
import useAuth from '../../lib/auth';
import { colors, fonts, shadows, weights } from '../../theme';

export default function CRDashboard() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user, logout } = useAuth();
  const dashboard = useCRDashboard(Boolean(user));
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const data = dashboard.data;
  const reloadData = () => {
    dashboard.refetch();
    queryClient.invalidateQueries({ queryKey: ['timetable'] });
  };

  const handleSignOut = async () => {
    await logout();
    toast.info('Signed out of CR workspace');
    router.replace('/cr-login');
  };

  const confirmDeleteOverride = async () => {
    if (!deleteTargetId) return;
    setDeleting(true);
    try {
      await deleteCROverride(deleteTargetId);
      toast.success('Timetable override removed successfully');
      reloadData();
    } catch (err) {
      toast.error(err.message || 'Failed to remove override');
    } finally {
      setDeleting(false);
      setDeleteTargetId(null);
    }
  };

  if (dashboard.isPending) {
    return (
      <View style={{ padding: 16 }}>
        <ScheduleState variant="loading" message="Loading your class representative workspace…" />
      </View>
    );
  }

  if (dashboard.isError && !data) {
    return (
      <View style={{ padding: 16 }}>
        <ScheduleState variant="error" message={`Could not connect to workspace: ${dashboard.error?.message || 'Could not load CR dashboard data.'}`}>
          <Button title="Try again" onPress={reloadData} />
        </ScheduleState>
      </View>
    );
  }

  const classInfo = data?.class || { id: user?.classId, label: 'Assigned Class' };
  const todayTimetable = data?.timetable?.slots || [];

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground opacity={0.15} />
      <ScrollView
        testID="cr-dashboard"
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={dashboard.isRefetching} onRefresh={reloadData} colors={[colors.saffron]} />}
      >
        <View style={styles.header}>
          <Kicker>Class Representative Workspace</Kicker>
          <Text style={styles.h1} accessibilityRole="header">
            Welcome, {user?.username || 'CR'}
          </Text>
          <View style={styles.assignedTag}>
            <Text style={styles.assignedLabel}>Assigned Class:</Text>
            <Text style={styles.assignedValue}>{classInfo.label}</Text>
          </View>
          <View style={styles.actions}>
            <Button title="View Public Timetable ↗" onPress={() => router.push(`/timetable/${classInfo.id}`)} style={{ flex: 1 }} textStyle={{ fontSize: 13 }} />
            <Button variant="secondary" title="Sign out" onPress={handleSignOut} style={{ flex: 1 }} textStyle={{ fontSize: 13 }} testID="cr-sign-out" />
          </View>
        </View>

        <View style={{ gap: 32 }}>
          <OverrideForm
            subjects={data?.subjects || []}
            faculty={data?.faculty || []}
            onCreated={(created) => {
              toast.success(`Override scheduled for ${created.date} (${created.startTime} – ${created.endTime})`);
              reloadData();
            }}
          />

          <View style={styles.previewCard}>
            <View style={styles.previewHeader}>
              <View style={{ flex: 1 }}>
                <Kicker style={{ marginBottom: 4 }}>Live Schedule</Kicker>
                <Text style={styles.sectionTitle}>Today’s Class Timetable</Text>
              </View>
              <Pressable accessibilityRole="link" onPress={() => router.push(`/timetable/${classInfo.id}`)}>
                <Text style={styles.textButton}>Full timetable →</Text>
              </Pressable>
            </View>
            {todayTimetable.length === 0 ? (
              <Text style={styles.emptyPreview}>No active sessions scheduled for today, or today is a non-teaching day.</Text>
            ) : (
              <TimetableGrid slots={todayTimetable} onOpen={setSelectedSlot} isToday />
            )}
          </View>

          <OverrideList overrides={data?.upcomingOverrides || []} onDelete={(id) => setDeleteTargetId(id)} />
        </View>
      </ScrollView>

      <ConfirmDialog
        isOpen={!!deleteTargetId}
        title="Remove Timetable Override?"
        message="Are you sure you want to delete this override? The standard weekly recurring timetable slot will take effect once deleted."
        confirmText="Delete Override"
        cancelText="Keep Override"
        danger
        busy={deleting}
        onConfirm={confirmDeleteOverride}
        onCancel={() => setDeleteTargetId(null)}
      />
      <FacultyDetailsSheet slot={selectedSlot} day="Today" onClose={() => setSelectedSlot(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingTop: 32, paddingHorizontal: 14, paddingBottom: 56 },
  header: { paddingBottom: 28, borderBottomWidth: 2, borderBottomColor: colors.ink, marginBottom: 32, gap: 6 },
  h1: { color: colors.ink, fontFamily: fonts.display, fontSize: 38.4, fontWeight: weights.bold, letterSpacing: -2.3, lineHeight: 38 },
  assignedTag: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 8, paddingVertical: 6, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paperLight, marginTop: 8, flexWrap: 'wrap' },
  assignedLabel: { color: '#4a5463', fontSize: 13.6 },
  assignedValue: { color: colors.saffronDark, fontSize: 15.2, fontWeight: weights.bold },
  actions: { flexDirection: 'row', gap: 12, marginTop: 18 },
  previewCard: { padding: 22, borderWidth: 1, borderColor: colors.panelBorder, borderTopWidth: 5, borderTopColor: colors.indigo, backgroundColor: colors.paperLight, ...shadows.placeholder, marginRight: 8 },
  previewHeader: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingBottom: 18, borderBottomWidth: 1, borderBottomColor: colors.line, marginBottom: 22 },
  sectionTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 26, fontWeight: weights.bold, letterSpacing: -1, lineHeight: 28 },
  textButton: { color: colors.saffronDark, fontSize: 13.3, fontWeight: weights.heavy, textDecorationLine: 'underline' },
  emptyPreview: { paddingVertical: 32, color: colors.muted, textAlign: 'center', fontSize: 14, lineHeight: 22 },
});
