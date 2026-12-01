/**
 * Port of pages/LiveMonitorPage.jsx — real-time / simulated observation, KPI counters,
 * Live Ongoing Radar, Year-wise Master Matrix, Room Utilization.
 * Mobile changes: clock & "now" are IST; auto-refresh (25 s) runs only while this screen is focused
 * and the app is in the foreground; quick-period times are 24-hour (see NOTES B4).
 */
import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { getAdminLiveMonitor, getAdminMasterMatrix } from '../../api/admin';
import { ConsoleHeader, consoleStyles } from '../../components/Console';
import DateTimeField from '../../components/DateTimeField';
import FacultyAvatar from '../../components/FacultyAvatar';
import ViewToggle from '../../components/ViewToggle';
import { PillTabs, YEAR_TABS } from '../../components/YearTabs';
import { Alert, Badge, Button, PaperBackground, ScheduleState, TextField } from '../../components/ui';
import useFetchEffect from '../../hooks/useFetchEffect';
import useAuth from '../../lib/auth';
import { colors, fonts, shadows, weights } from '../../theme';
import { formatClockDate } from '../../utils/format';
import { istClockString, istTimeString, todayIsoIST } from '../../utils/ist';
import { DAY_NAMES } from '../../utils/timetable';

export const QUICK_PERIODS = [
  { label: 'P1 (09:00)', time: '09:20' },
  { label: 'P2 (09:50)', time: '10:15' },
  { label: 'P3 (10:40)', time: '11:00' },
  { label: 'Lunch (11:30)', time: '11:45' },
  { label: 'P4 (12:10)', time: '12:30' },
  { label: 'P5 (01:00)', time: '13:25' },
  { label: 'P6 (01:50)', time: '14:15' },
  { label: 'P7 (02:40)', time: '15:00' },
];

const POLL_MS = 25000;

export function filterLiveSessions(sessions = [], yearFilter, searchQuery) {
  const q = searchQuery.trim().toLowerCase();
  return sessions.filter((s) => {
    if (yearFilter !== 'ALL' && String(s.year) !== String(yearFilter)) return false;
    if (!q) return true;
    return (
      (s.branch || '').toLowerCase().includes(q) ||
      (s.section || '').toLowerCase().includes(q) ||
      (s.subject?.code || '').toLowerCase().includes(q) ||
      (s.subject?.name || '').toLowerCase().includes(q) ||
      (s.faculty?.name || '').toLowerCase().includes(q) ||
      (s.batchBFaculty?.name || '').toLowerCase().includes(q) ||
      (s.room || '').toLowerCase().includes(q)
    );
  });
}

function useWallClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export default function LiveMonitorPage() {
  const { logout } = useAuth();
  const wallClock = useWallClock();
  const [isLiveMode, setIsLiveMode] = useState(true);
  const [simDate, setSimDate] = useState(todayIsoIST);
  const [simTime, setSimTime] = useState(istTimeString);
  const [activeView, setActiveView] = useState('live');
  const [yearFilter, setYearFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [matrixDayFilter, setMatrixDayFilter] = useState('ALL');
  const [expandedBranches, setExpandedBranches] = useState({});
  const [liveData, setLiveData] = useState(null);
  const [matrixData, setMatrixData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  // In live mode the observed date/time follow the IST wall clock (minute resolution).
  const selectedDate = isLiveMode ? todayIsoIST(wallClock) : simDate;
  const selectedTime = isLiveMode ? istTimeString(wallClock) : simTime;

  const fetchLiveData = useCallback(async () => {
    try {
      setError(null);
      const res = await getAdminLiveMonitor({ date: selectedDate, time: selectedTime, year: yearFilter });
      if (res?.success) setLiveData(res.data);
    } catch (err) {
      setError(err.message || 'Failed to fetch live monitoring data');
    }
  }, [selectedDate, selectedTime, yearFilter]);

  const fetchMatrixData = useCallback(async () => {
    try {
      const res = await getAdminMasterMatrix({ year: yearFilter, day: matrixDayFilter, date: selectedDate });
      if (res?.success) setMatrixData(res.data);
    } catch (err) {
      setError(err.message || 'Failed to fetch master matrix');
    }
  }, [yearFilter, matrixDayFilter, selectedDate]);

  // Primary load: whenever view/filters/observed minute change.
  // fetchLiveData changes every minute in live mode → refetch each minute, like the web's 1s clock + effect.
  useFetchEffect(() => {
    let mounted = true;
    const p = activeView === 'matrix' ? fetchMatrixData() : fetchLiveData();
    p.finally(() => mounted && setLoading(false));
    return () => {
      mounted = false;
    };
  }, [activeView, fetchLiveData, fetchMatrixData]);

  // Pause polling when the screen is not focused or the app is backgrounded.
  const focused = useIsFocused();
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setAppActive(s === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!autoRefresh || !isLiveMode || !focused || !appActive) return undefined;
    const interval = setInterval(() => {
      fetchLiveData();
    }, POLL_MS);
    return () => clearInterval(interval);
  }, [autoRefresh, isLiveMode, focused, appActive, fetchLiveData]);

  const handleResetToNow = () => setIsLiveMode(true);
  const handleSetTime = (newTime, newDate) => {
    setSimDate(newDate || selectedDate);
    setSimTime(newTime || selectedTime);
    setIsLiveMode(false);
  };

  const toggleBranch = (yearNum, branchName) =>
    setExpandedBranches((prev) => {
      if (prev[yearNum] === branchName) {
        const next = { ...prev };
        delete next[yearNum];
        return next;
      }
      return { ...prev, [yearNum]: branchName };
    });

  const filteredLiveSessions = useMemo(() => filterLiveSessions(liveData?.liveSessions, yearFilter, searchQuery), [liveData, yearFilter, searchQuery]);
  const sessionsByYear = useMemo(() => {
    const map = { 1: [], 2: [], 3: [], 4: [] };
    for (const s of filteredLiveSessions) (map[s.year || 1] ||= []).push(s);
    return map;
  }, [filteredLiveSessions]);

  const onRefresh = async () => {
    setRefreshing(true);
    await (activeView === 'matrix' ? fetchMatrixData() : fetchLiveData());
    setRefreshing(false);
  };

  const handleSignOut = async () => {
    await logout();
    router.replace('/admin-login');
  };

  const years = [1, 2, 3, 4].filter((y) => yearFilter === 'ALL' || String(y) === String(yearFilter));

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground opacity={0.13} />
      <ScrollView testID="live-monitor" contentContainerStyle={consoleStyles.page} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.saffron]} />}>
        <ConsoleHeader live kicker="GRIET Live Operations Monitor" title="Classroom Live Tracker & Master Schedule">
          <Text style={styles.subtext}>Real-time institutional classroom observation, active room allocations & year-wise timetable matrix.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Button mini variant="secondary" title="← Admin Console" onPress={() => router.navigate('/admin')} />
            <Button mini variant="secondary" title="Interactive Designer →" onPress={() => router.push('/admin/designer')} />
            <Button mini title="Sign out" onPress={handleSignOut} />
          </View>
        </ConsoleHeader>

        {/* Clock & simulation controls */}
        <View style={styles.clockCard}>
          <View style={styles.clockHeader}>
            <Text style={[styles.liveBadge, isLiveMode ? styles.liveBadgeOn : styles.liveBadgeSim]} testID="live-mode-badge">
              {isLiveMode ? '● REAL-TIME STREAM' : '⏱ SIMULATED OBSERVATION'}
            </Text>
            <Button mini variant={isLiveMode ? 'secondary' : 'admin'} title="Jump to Live Now" onPress={handleResetToNow} disabled={isLiveMode} testID="jump-live" />
          </View>
          <Text style={styles.clockDigits} testID="monitor-clock">
            {isLiveMode ? istClockString(wallClock) : `${selectedTime}:00`}
          </Text>
          <Text style={styles.clockSub}>{isLiveMode ? formatClockDate(wallClock) : `${selectedDate} (${liveData?.dayName || 'Day'})`}</Text>
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
            <DateTimeField style={{ flex: 1 }} label="Observe Date:" mode="date" value={selectedDate} onChange={(v) => handleSetTime(null, v)} testID="observe-date" />
            <DateTimeField style={{ flex: 1 }} label="Observe Time (HH:MM):" mode="time" value={selectedTime} onChange={(v) => handleSetTime(v, null)} testID="observe-time" />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Switch value={autoRefresh} onValueChange={setAutoRefresh} trackColor={{ true: colors.kpiGreen }} accessibilityLabel="Auto-refresh (25s)" />
            <Text style={styles.small}>Auto-refresh (25s)</Text>
          </View>
          <Text style={[styles.small, { marginTop: 12, marginBottom: 6, fontWeight: weights.heavy }]}>Jump to Period:</Text>
          <PillTabs tabs={QUICK_PERIODS.map((q) => ({ id: q.time, label: q.label }))} value={isLiveMode ? null : selectedTime} onChange={(t) => handleSetTime(t, null)} testIDPrefix="quick" />
        </View>

        {/* KPIs */}
        {liveData?.summary ? (
          <View style={styles.kpis}>
            {[
              ['🟢', liveData.summary.classesInSession, 'Classes Currently in Session', `out of ${liveData.summary.totalClasses} registered classes`, colors.kpiGreen],
              ['👨‍🏫', liveData.summary.facultyTeaching, 'Faculty Actively Teaching', 'in live classrooms & laboratories', colors.kpiBlue],
              ['🚪', liveData.summary.roomsOccupied, 'Rooms Occupied', 'theory halls & laboratories in use', colors.kpiPurple],
              ['⚡', liveData.summary.activeOverridesToday, 'Active Schedule Overrides', 'CR adjustments applied today', colors.kpiAmber],
            ].map(([icon, value, title, meta, accent]) => (
              <View key={title} style={[styles.kpi, { borderLeftColor: accent }]}>
                <Text style={{ fontSize: 22 }}>{icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.kpiValue}>{value}</Text>
                  <Text style={styles.kpiTitle}>{title}</Text>
                  <Text style={styles.kpiMeta}>{meta}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {/* View tabs & filters */}
        <ViewToggle
          scroll
          value={activeView}
          onChange={(v) => {
            setLoading(true);
            setActiveView(v);
          }}
          options={[
            { value: 'live', label: '📡 Live Ongoing Radar' },
            { value: 'matrix', label: '📅 Year-wise Master Matrix' },
            { value: 'rooms', label: '🏢 Room Utilization' },
          ]}
        />
        <TextField style={{ marginTop: 14 }} value={searchQuery} onChangeText={setSearchQuery} placeholder="Filter by Room, Branch, Subject or Faculty..." autoCapitalize="none" testID="monitor-search" />
        <View style={{ marginBottom: 16 }}>
          <PillTabs tabs={YEAR_TABS} value={yearFilter} onChange={setYearFilter} testIDPrefix="monitor-year" />
        </View>

        {error ? <Alert type="error">{error}</Alert> : null}

        {activeView === 'live' ? (
          loading ? (
            <ScheduleState variant="loading" message="Scanning active classrooms and teaching sessions…" />
          ) : filteredLiveSessions.length === 0 ? (
            <View style={styles.emptyLive} testID="live-empty">
              <Text style={{ fontSize: 44, textAlign: 'center' }}>🌙</Text>
              <Text style={styles.emptyTitle}>
                No Classes Currently In Session for {liveData?.dayName || 'this time'} ({selectedTime})
              </Text>
              <Text style={styles.emptyText}>Either classes have concluded for the day, or it is a break/weekend. You can inspect active academic periods by tapping below:</Text>
              <View style={{ gap: 10, marginTop: 14 }}>
                <Button variant="secondary" title="Simulate Monday 10:15 AM" onPress={() => handleSetTime('10:15', '2026-10-05')} testID="simulate-mon-am" />
                <Button variant="secondary" title="Simulate Monday 02:15 PM" onPress={() => handleSetTime('14:15', '2026-10-05')} />
                <Button variant="admin" title="View Complete Weekly Matrix →" onPress={() => setActiveView('matrix')} />
              </View>
            </View>
          ) : (
            years.map((yearNum) => {
              const sessions = sessionsByYear[yearNum] || [];
              if (sessions.length === 0) return null;
              return (
                <View key={yearNum} style={{ marginBottom: 22 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                    <Text style={styles.yearPill}>Year {yearNum}</Text>
                    <Text style={styles.small}>
                      {sessions.length} {sessions.length === 1 ? 'class' : 'classes'} in session right now
                    </Text>
                  </View>
                  {sessions.map((s) => (
                    <LiveCard key={`${s.classId}-${s.startTime}`} session={s} />
                  ))}
                </View>
              );
            })
          )
        ) : null}

        {activeView === 'matrix' ? (
          <View>
            <Text style={[styles.small, { fontWeight: weights.heavy, marginBottom: 6 }]}>Day of Week:</Text>
            <View style={{ marginBottom: 14 }}>
              <PillTabs
                tabs={[{ id: 'ALL', label: 'Full Week (Mon–Sat)' }, ...DAY_NAMES.map((d, i) => ({ id: String(i), label: d }))]}
                value={matrixDayFilter}
                onChange={(v) => {
                  setLoading(true);
                  setMatrixDayFilter(v);
                }}
                testIDPrefix="matrix-day"
              />
            </View>
            {loading ? (
              <ScheduleState variant="loading" message="Loading master schedule matrix with room allocations…" />
            ) : !matrixData?.years ? (
              <Text style={styles.small}>No master timetable schedules available.</Text>
            ) : (
              years.map((yearNum) => {
                const branches = Object.keys(matrixData.years[yearNum] || {});
                const activeBranch = expandedBranches[yearNum];
                return (
                  <View key={yearNum} style={styles.matrixYear}>
                    <Text style={styles.matrixYearTitle}>Year {yearNum}</Text>
                    {branches.length === 0 ? (
                      <Text style={[styles.small, { fontStyle: 'italic' }]}>No classes registered for Year {yearNum}</Text>
                    ) : (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        {branches.map((b) => {
                          const on = activeBranch === b;
                          return (
                            <Pressable key={b} onPress={() => toggleBranch(yearNum, b)} style={[styles.branchPill, on && styles.branchPillOn]} accessibilityState={{ expanded: on }} testID={`matrix-branch-${yearNum}-${b}`}>
                              <Text style={[styles.branchName, on && { color: colors.white }]}>{b}</Text>
                              <Text style={[styles.small, on && { color: '#f7ca88' }]}>{(matrixData.years[yearNum][b] || []).length} sec</Text>
                              <Text style={[styles.small, on && { color: colors.white }]}>{on ? '▲' : '▼'}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    )}
                    {activeBranch && matrixData.years[yearNum][activeBranch] ? (
                      <View style={{ marginTop: 14, gap: 14 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Text style={styles.expandedTitle}>
                            Year {yearNum} • {activeBranch} Department Timetables
                          </Text>
                          <Text style={styles.closeLink} onPress={() => toggleBranch(yearNum, activeBranch)}>
                            × Close
                          </Text>
                        </View>
                        {matrixData.years[yearNum][activeBranch].map((cls) => (
                          <MiniSchedule key={cls.id} cls={cls} periods={matrixData.periods || []} />
                        ))}
                      </View>
                    ) : null}
                  </View>
                );
              })
            )}
          </View>
        ) : null}

        {activeView === 'rooms' ? (
          loading ? (
            <ScheduleState variant="loading" message="Auditing room occupancy across campus…" />
          ) : !liveData?.roomOccupancy || liveData.roomOccupancy.length === 0 ? (
            <Text style={styles.small}>No active classrooms or laboratories currently registered as occupied at {selectedTime}.</Text>
          ) : (
            liveData.roomOccupancy.map((roomItem) => (
              <View key={roomItem.room} style={styles.roomCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <Text style={styles.roomNumber}>🚪 {roomItem.room}</Text>
                  <Badge kind="success">OCCUPIED</Badge>
                </View>
                {roomItem.sessions.map((sess, idx) => (
                  <View key={idx} style={styles.roomSession}>
                    <Text style={{ fontWeight: weights.heavy, color: colors.ink }}>
                      {sess.classLabel} · <Text style={styles.small}>{sess.startTime} – {sess.endTime}</Text>
                    </Text>
                    <Text style={{ color: colors.ink, fontSize: 13 }}>
                      {sess.subject?.code}: {sess.subject?.name}
                    </Text>
                    <Text style={styles.small}>
                      {sess.faculty ? `Teacher: ${sess.faculty.name}` : 'Unassigned'}
                      {sess.batchBFaculty ? ` & ${sess.batchBFaculty.name}` : ''}
                    </Text>
                  </View>
                ))}
              </View>
            ))
          )
        ) : null}
      </ScrollView>
    </View>
  );
}

function Instructor({ faculty, batch, kicker }) {
  return (
    <View style={[styles.instructor, batch === 'B' && { backgroundColor: '#f5f3ff', borderColor: '#ddd6fe' }]}>
      {batch ? <Text style={[styles.batchTag, batch === 'B' && { backgroundColor: colors.kpiPurple }]}>Batch {batch}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <FacultyAvatar faculty={faculty} size="medium" />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <Text style={styles.kicker}>{kicker}</Text>
            {faculty.staffId ? <Text style={styles.staffId}>ID: {faculty.staffId}</Text> : null}
          </View>
          <Text style={styles.facultyName} numberOfLines={1}>
            {faculty.name}
          </Text>
          <Text style={styles.small} numberOfLines={1}>
            {faculty.designation ? `${faculty.designation} · ` : ''}
            {faculty.department || 'Faculty'}
          </Text>
        </View>
      </View>
    </View>
  );
}

function LiveCard({ session }) {
  const isBreak = session.subject?.isBreak || session.subject?.code === 'LUNCH';
  const nextUp = session.nextUpcoming;
  return (
    <View style={[styles.liveCard, session.isOverride && { borderLeftColor: colors.kpiAmber }, isBreak && { opacity: 0.85 }]} testID={`live-card-${session.classId}`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={styles.classBadge}>
          {session.branch}-{session.section} <Text style={styles.small}>Y{session.year}</Text>
        </Text>
        <Text style={styles.roomPill}>🚪 {session.room || 'TBA'}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 10 }}>
        <Text style={styles.subjectCode}>{session.subject?.code || '---'}</Text>
        {session.subject?.electiveTag ? <Badge kind="elective">{session.subject.electiveTag}</Badge> : null}
        {session.isOverride ? <Badge kind="warning">⚡ Substitute</Badge> : null}
      </View>
      <Text style={styles.subjectName} numberOfLines={1}>
        {session.subject?.name || 'Academic Session'}
      </Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
        <Text style={styles.small}>
          ⏱ {session.startTime} – {session.endTime}
        </Text>
        <Text style={styles.remaining}>{session.remaining}m left</Text>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${Math.max(0, Math.min(100, session.progressPercent || 0))}%` }]} />
      </View>
      <View style={{ marginTop: 12, gap: 8 }}>
        {isBreak ? (
          <Text style={styles.breakTag}>Scheduled Break / Recess</Text>
        ) : session.faculty ? (
          <>
            <Instructor faculty={session.faculty} batch={session.batchBFaculty ? 'A' : null} kicker="Faculty In-Charge" />
            {session.batchBFaculty ? <Instructor faculty={session.batchBFaculty} batch="B" kicker="Co-Faculty / Lab In-Charge" /> : null}
          </>
        ) : (
          <Text style={styles.unassigned}>No Faculty Assigned</Text>
        )}
      </View>
      {nextUp ? (
        <Text style={styles.nextUp}>
          Next up ({nextUp.startTime}): {nextUp.subject?.code || '---'} in <Text style={{ fontWeight: weights.heavy }}>{nextUp.room || 'TBA'}</Text>
        </Text>
      ) : null}
    </View>
  );
}

function MiniSchedule({ cls, periods }) {
  return (
    <View style={styles.sectionCard}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTag}>Section {cls.section}</Text>
          <Text style={styles.small}>
            Default Theory Room: <Text style={{ fontWeight: weights.heavy, color: colors.ink }}>{cls.defaultRoom}</Text>
          </Text>
        </View>
        <Button mini variant="secondary" title="Open in Designer →" onPress={() => router.push(`/admin/designer?classId=${cls.id}`)} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator>
        <View>
          <View style={{ flexDirection: 'row' }}>
            <Text style={[styles.miniTh, { width: 84 }]}>Day</Text>
            {periods.map((p, i) => (
              <Text key={i} style={styles.miniTh}>
                {p.isBreak ? 'BREAK' : p.name || `P${p.periodNumber || i + 1}`}
                {'\n'}
                <Text style={{ fontWeight: weights.regular, fontSize: 10 }}>
                  {p.startTime}–{p.endTime}
                </Text>
              </Text>
            ))}
          </View>
          {(cls.days || []).map((d) => (
            <View key={d.day} style={{ flexDirection: 'row' }}>
              <Text style={[styles.miniDay, { width: 84 }]}>{d.dayName}</Text>
              {periods.map((period, pIdx) => {
                const slot = d.slots.find((s) => s.startTime === period.startTime);
                if (!slot) {
                  return (
                    <Text key={pIdx} style={[styles.miniCell, { color: '#b0a693', textAlign: 'center' }]}>
                      —
                    </Text>
                  );
                }
                const isBreak = slot.subject?.isBreak || slot.subject?.code === 'LUNCH';
                return (
                  <View key={pIdx} style={[styles.miniCell, isBreak && { backgroundColor: '#f0e7d5' }]}>
                    <Text style={{ fontWeight: weights.heavy, color: colors.ink, fontSize: 12 }} numberOfLines={1}>
                      {slot.subject?.code || '---'}
                    </Text>
                    <Text style={styles.miniRoom}>{slot.room || 'TBA'}</Text>
                    {slot.faculty ? (
                      <Text style={{ fontSize: 10, color: colors.muted }} numberOfLines={1}>
                        {slot.faculty.name.split(' ').slice(0, 2).join(' ')}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  subtext: { width: '100%', color: colors.muted, fontSize: 14, lineHeight: 20, marginBottom: 6 },
  small: { color: colors.muted, fontSize: 12.5 },
  clockCard: { padding: 16, marginBottom: 20, borderWidth: 1, borderColor: colors.panelBorder, backgroundColor: colors.paperLight, ...shadows.medium, marginRight: 4 },
  clockHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  liveBadge: { paddingVertical: 4, paddingHorizontal: 8, fontSize: 11, fontWeight: weights.heavy, letterSpacing: 0.8, overflow: 'hidden' },
  liveBadgeOn: { backgroundColor: '#e2f4ea', color: '#276749' },
  liveBadgeSim: { backgroundColor: colors.warningAlertBg, color: colors.warningText },
  clockDigits: { marginTop: 10, color: colors.ink, fontFamily: fonts.mono, fontSize: 36, fontWeight: weights.heavy, letterSpacing: 1 },
  clockSub: { color: colors.muted, fontSize: 13.5, fontWeight: weights.semibold },
  kpis: { gap: 10, marginBottom: 20 },
  kpi: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderLeftWidth: 6, ...shadows.small, marginRight: 4 },
  kpiValue: { color: colors.ink, fontFamily: fonts.display, fontSize: 28, fontWeight: weights.heavy, lineHeight: 30 },
  kpiTitle: { color: colors.ink, fontWeight: weights.heavy, fontSize: 13.5 },
  kpiMeta: { color: colors.muted, fontSize: 12 },
  emptyLive: { padding: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paperLight, gap: 6 },
  emptyTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 20, fontWeight: weights.bold, textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  yearPill: { paddingVertical: 5, paddingHorizontal: 12, backgroundColor: colors.ink, color: colors.white, fontWeight: weights.heavy, fontSize: 15 },
  liveCard: { padding: 14, marginBottom: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderLeftWidth: 5, borderLeftColor: colors.kpiGreen, ...shadows.medium, marginRight: 4 },
  classBadge: { color: colors.ink, fontFamily: fonts.display, fontSize: 17, fontWeight: weights.heavy },
  roomPill: { paddingVertical: 3, paddingHorizontal: 9, backgroundColor: '#eaf1fb', color: '#1a4f9c', fontWeight: weights.heavy, fontSize: 12.5, overflow: 'hidden' },
  subjectCode: { color: colors.ink, fontFamily: fonts.display, fontSize: 20, fontWeight: weights.heavy },
  subjectName: { color: colors.muted, fontSize: 13.5 },
  remaining: { color: colors.saffronDark, fontSize: 12, fontWeight: weights.heavy },
  progressTrack: { height: 3, marginTop: 6, backgroundColor: '#ede4d2' },
  progressFill: { height: 3, backgroundColor: colors.kpiGreen },
  instructor: { padding: 10, borderWidth: 1, borderColor: '#d1fae5', backgroundColor: '#f0fdf4' },
  batchTag: { alignSelf: 'flex-start', marginBottom: 6, paddingHorizontal: 6, paddingVertical: 1, backgroundColor: colors.kpiGreen, color: colors.white, fontSize: 10, fontWeight: weights.heavy, overflow: 'hidden' },
  kicker: { color: colors.muted, fontSize: 10, fontWeight: weights.heavy, letterSpacing: 0.8, textTransform: 'uppercase' },
  staffId: { color: colors.ink, fontFamily: fonts.mono, fontSize: 10.5, fontWeight: weights.bold },
  facultyName: { color: colors.ink, fontSize: 15.5, fontWeight: weights.heavy },
  breakTag: { color: '#7b6e59', fontWeight: weights.heavy, fontStyle: 'italic' },
  unassigned: { color: colors.muted, fontStyle: 'italic' },
  nextUp: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#efe8da', color: colors.ink, fontSize: 13 },
  matrixYear: { padding: 14, marginBottom: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paperLight, borderLeftWidth: 3, borderLeftColor: colors.ink, marginRight: 4 },
  matrixYearTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 19.2, fontWeight: weights.heavy, marginBottom: 10 },
  branchPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12, backgroundColor: colors.white, borderWidth: 1.5, borderColor: '#cfc4b0', borderRadius: 4 },
  branchPillOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  branchName: { color: colors.ink, fontFamily: fonts.display, fontWeight: weights.heavy, fontSize: 16 },
  expandedTitle: { flex: 1, color: colors.ink, fontFamily: fonts.display, fontWeight: weights.heavy, fontSize: 16 },
  closeLink: { color: colors.saffronDark, fontWeight: weights.heavy },
  sectionCard: { padding: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  sectionTag: { color: colors.ink, fontFamily: fonts.display, fontSize: 16, fontWeight: weights.heavy },
  miniTh: { width: 92, padding: 6, backgroundColor: colors.ink, color: colors.white, fontSize: 11, fontWeight: weights.heavy, borderWidth: 0.5, borderColor: '#28374d' },
  miniDay: { padding: 6, backgroundColor: '#f1ebd9', color: colors.ink, fontWeight: weights.heavy, fontSize: 12, borderWidth: 0.5, borderColor: '#dcd3bf' },
  miniCell: { width: 92, minHeight: 58, padding: 5, borderWidth: 0.5, borderColor: '#dcd3bf' },
  miniRoom: { alignSelf: 'flex-start', marginVertical: 2, paddingHorizontal: 4, backgroundColor: '#eaf1fb', color: '#1a4f9c', fontSize: 10, fontWeight: weights.heavy },
  roomCard: { padding: 14, marginBottom: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, ...shadows.small, marginRight: 4 },
  roomNumber: { color: colors.ink, fontFamily: fonts.display, fontSize: 20, fontWeight: weights.heavy },
  roomSession: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#efe8da', gap: 2 },
});
