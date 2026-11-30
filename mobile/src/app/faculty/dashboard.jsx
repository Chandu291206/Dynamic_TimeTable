/** Port of pages/FacultyDashboard.jsx (Timetable Layout matrix + Timetable Slots list). */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { LONG_REQUEST_MS } from '../../api/client';
import { scrapeMyFacultyProfile } from '../../api/faculty';
import { ConsoleHeader, EmptyCard, NavTabs, RowCard, TagText, consoleStyles } from '../../components/Console';
import FacultyAvatar from '../../components/FacultyAvatar';
import { cellStyles, matrixFrames, useMatrixParts } from '../../components/MatrixGrid';
import { useIstMinutes } from '../../components/TimetableGrid';
import { useToast } from '../../components/Toast';
import { Alert, Badge, Button, PaperBackground, ScheduleState } from '../../components/ui';
import { keys, useFacultyDashboard } from '../../hooks/queries';
import useAuth from '../../lib/auth';
import { colors, fonts, shadows, weights } from '../../theme';
import { todayIsoIST, timetableDayOfIso } from '../../utils/ist';
import { DAY_NAMES, buildFacultyDayRow, facultyPeriods, facultySlotLookup, isSlotCurrent } from '../../utils/timetable';

export default function FacultyDashboard() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const dashboard = useFacultyDashboard(Boolean(user));
  const [scraping, setScraping] = useState(false);
  const [error, setError] = useState('');
  const [activeView, setActiveView] = useState('timetable');
  const minutes = useIstMinutes(true);

  const data = dashboard.data;
  const periods = useMemo(() => facultyPeriods(data), [data]);
  const lookup = useMemo(() => facultySlotLookup(data, periods), [data, periods]);
  const todayDayIndex = timetableDayOfIso(todayIsoIST());

  const handleScrapeProfile = async () => {
    setScraping(true);
    setError('');
    try {
      const res = await scrapeMyFacultyProfile({ timeoutMs: LONG_REQUEST_MS });
      queryClient.setQueryData(keys.facultyDashboard, (prev) => (prev ? { ...prev, faculty: res.data?.faculty || prev.faculty } : prev));
      toast.showToast('Your official faculty profile and photo have been refreshed.', 'success');
    } catch (err) {
      setError(err.message || 'Failed to scrape your profile from GRIET website.');
    } finally {
      setScraping(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    router.replace('/faculty-login');
  };

  const columns = periods.map((p, pIdx) => ({ key: `${p.startTime}-${p.endTime}`, label: `PERIOD ${p.period || pIdx + 1}`, time: `${p.startTime} - ${p.endTime}` }));
  const rows = DAY_NAMES.map((name, day) => {
    const isToday = day === todayDayIndex;
    return {
      key: String(day),
      dayName: name,
      isToday,
      cells: buildFacultyDayRow(day, periods, lookup).map((c) => ({
        key: `${day}-${c.startIndex}`,
        startIndex: c.startIndex,
        span: c.span,
        render: () =>
          c.slots.length === 0 ? (
            <View style={cellStyles.empty}>
              <Text style={cellStyles.emptyDash}>—</Text>
            </View>
          ) : (
            <View style={[cellStyles.td, isToday && c.slots.some((s) => isSlotCurrent(s, minutes)) && cellStyles.current]}>
              {c.slots.map((s, i) => (
                <Pressable
                  key={s.id}
                  accessibilityRole="link"
                  onPress={() => s.class && router.push(`/timetable/${s.class.id}`)}
                  style={({ pressed }) => [styles.slot, c.slots.length > 1 && i < c.slots.length - 1 && styles.slotDivider, pressed && cellStyles.pressed]}
                >
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
                    <Text style={cellStyles.subject} numberOfLines={1}>
                      {s.subject?.code || s.subject?.name || 'Class'}
                    </Text>
                    {s.batch !== 'All' ? <Badge kind="elective">{s.batch}</Badge> : null}
                  </View>
                  <Text style={[cellStyles.faculty, { color: '#2b241d', fontWeight: weights.semibold }]} numberOfLines={1}>
                    {s.class ? `Y${s.class.year} · ${s.class.branch} · Sec ${s.class.section}` : 'Unassigned Class'}
                  </Text>
                  <Text style={cellStyles.meta}>{s.room ? `Room ${s.room}` : 'Room TBA'}</Text>
                </Pressable>
              ))}
            </View>
          ),
      })),
    };
  });
  const currentCol = periods.findIndex((p) => isSlotCurrent(p, minutes));
  const matrix = useMatrixParts({ testID: 'faculty-matrix', periods: columns, rows, initialColumn: currentCol, cornerLabel: 'DAY / PERIOD', rowHeight: 104 });

  if (dashboard.isPending) {
    return (
      <View style={{ padding: 16 }}>
        <ScheduleState variant="loading" message="Loading your faculty timetable…" />
      </View>
    );
  }

  const faculty = data?.faculty;
  const slots = data?.slots || [];
  const loadError = dashboard.isError && !data ? dashboard.error?.message || 'Failed to load your faculty schedule.' : '';
  const showMatrix = slots.length > 0 && activeView === 'timetable';

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground opacity={0.13} />
      <ScrollView
        testID="faculty-dashboard"
        contentContainerStyle={consoleStyles.page}
        stickyHeaderIndices={showMatrix ? [4] : undefined}
        refreshControl={<RefreshControl refreshing={dashboard.isRefetching} onRefresh={() => dashboard.refetch()} colors={[colors.saffron]} />}
      >
        <ConsoleHeader
          admin={false}
          kicker="Faculty Workspace"
          title={faculty?.name || user?.username || 'Faculty Dashboard'}
          tag={
            <>
              <TagText>Staff ID:</TagText>
              <TagText bold>{faculty?.staffId || '—'}</TagText>
              {faculty?.department ? <Badge kind="role">{faculty.department}</Badge> : null}
              {faculty?.designation ? <Badge>{faculty.designation}</Badge> : null}
            </>
          }
        >
          <Button variant="secondary" mini title={scraping ? 'Scraping Profile…' : '🌐 Scrape My Profile'} onPress={handleScrapeProfile} disabled={scraping} testID="scrape-profile" />
          <Button variant="secondary" mini title="All Timetables ↗" onPress={() => router.push('/timetables')} />
          <Button mini title="Sign out" onPress={handleSignOut} />
        </ConsoleHeader>

        <View>
          {error || loadError ? <Alert type="error">{error || loadError}</Alert> : null}
          {faculty ? (
            <View style={styles.profileCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                <FacultyAvatar faculty={faculty} size="large" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.profileName}>{faculty.name}</Text>
                  <Text style={styles.profileMeta}>{[faculty.designation, faculty.department, faculty.qualification].filter(Boolean).join(' · ') || 'Faculty Member'}</Text>
                  {faculty.email ? (
                    <Text style={styles.link} onPress={() => Linking.openURL(`mailto:${faculty.email}`)}>
                      {faculty.email}
                    </Text>
                  ) : null}
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <Badge>{`${slots.length} assigned ${slots.length === 1 ? 'slot' : 'slots'}`}</Badge>
                {faculty.profileSourceUrl ? <Button variant="secondary" mini title="Official GRIET Profile ↗" onPress={() => Linking.openURL(faculty.profileSourceUrl)} /> : null}
              </View>
            </View>
          ) : null}
        </View>

        <NavTabs
          value={activeView}
          onChange={setActiveView}
          tabs={[
            { id: 'timetable', icon: '📅', label: 'Timetable Layout' },
            { id: 'slots', icon: '⏱', label: `Timetable Slots (${slots.length})` },
          ]}
          testIDPrefix="faculty-view"
        />

        {slots.length === 0 ? <EmptyCard title="No classes assigned yet" message="You currently have no timetable slots assigned to your faculty profile." /> : <View />}
        {showMatrix ? <View style={matrixFrames.header}>{matrix.header}</View> : <View />}
        {showMatrix ? <View style={matrixFrames.body}>{matrix.body}</View> : null}

        {slots.length > 0 && activeView === 'slots' ? (
          <View>
            {slots.map((s) => (
              <RowCard
                key={s.id}
                testID={`faculty-slot-${s.id}`}
                title={`${s.dayName} · ${s.startTime} – ${s.endTime}`}
                lines={[
                  ['Year', s.class ? `Year ${s.class.year}` : '—'],
                  ['Class / Branch', s.class ? s.class.branch : '—'],
                  ['Section', s.class ? `Sec ${s.class.section}` : '—'],
                  ['Subject', `${s.subject?.code || '—'}${s.subject?.name && s.subject.name !== s.subject.code ? `  ${s.subject.name}` : ''}`],
                  ['Room', s.room || 'TBA'],
                ]}
                actions={s.class ? [{ label: 'Open class timetable ↗', onPress: () => router.push(`/timetable/${s.class.id}`) }] : []}
              >
                <Badge style={{ marginTop: 4 }}>{s.batch}</Badge>
              </RowCard>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  profileCard: { padding: 18, gap: 16, marginBottom: 24, borderWidth: 1, borderColor: colors.panelBorder, backgroundColor: colors.paperLight, ...shadows.medium, marginRight: 4 },
  profileName: { color: colors.ink, fontFamily: fonts.display, fontSize: 19.2, fontWeight: weights.bold, marginBottom: 4 },
  profileMeta: { color: '#5c554c', fontSize: 14.7 },
  link: { marginTop: 4, color: colors.saffronDark, fontSize: 14, fontWeight: weights.bold, textDecorationLine: 'underline' },
  slot: { flex: 1, justifyContent: 'center', gap: 3, paddingVertical: 6, paddingHorizontal: 9 },
  slotDivider: { borderBottomWidth: 1, borderStyle: 'dashed', borderBottomColor: '#e2d8c7' },
});
