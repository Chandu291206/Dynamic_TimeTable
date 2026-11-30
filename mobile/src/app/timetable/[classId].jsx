/** Port of pages/TimetablePage.jsx (Day view / Entire week). */
import { router, useLocalSearchParams } from 'expo-router';
import { useState, useSyncExternalStore } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import DateTimeField from '../../components/DateTimeField';
import FacultyDetailsSheet from '../../components/FacultyDetailsSheet';
import TimetableGrid from '../../components/TimetableGrid';
import TimetableSkeleton from '../../components/TimetableSkeleton';
import ViewToggle from '../../components/ViewToggle';
import { WeeklyBanner, WeeklyBottom, useWeeklyMatrixParts } from '../../components/WeeklyTimetableGrid';
import { matrixFrames } from '../../components/MatrixGrid';
import { Badge, Button, Kicker, PaperBackground, ScheduleState } from '../../components/ui';
import { toStatus, useDailyTimetable, useWeeklyTimetable } from '../../hooks/queries';
import { colors, fonts, weights } from '../../theme';
import { clearDefaultClassId, getDefaultClassId, setDefaultClassId, subscribeDefaultClass } from '../../utils/defaultClass';
import { formatDayLong, formatWeekRange } from '../../utils/format';
import { shiftIsoDate, todayIsoIST, weekdayOfIso } from '../../utils/ist';

function useDefaultClassId() {
  return useSyncExternalStore(subscribeDefaultClass, getDefaultClassId, getDefaultClassId);
}

export default function TimetablePage() {
  const { classId, view, date: dateParam } = useLocalSearchParams();
  const [viewMode, setViewMode] = useState(view === 'week' ? 'week' : 'day');
  const [date, setDate] = useState(() => (typeof dateParam === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : todayIsoIST()));
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [selectedSlotDay, setSelectedSlotDay] = useState('');
  const defaultClassId = useDefaultClassId();
  const isDefaultClass = String(defaultClassId) === String(classId);

  const daily = useDailyTimetable(classId, date, viewMode === 'day');
  const weekly = useWeeklyTimetable(classId, date, viewMode === 'week');
  const active = viewMode === 'day' ? daily : weekly;
  const activeStatus = toStatus(active);

  const classLabel = (viewMode === 'day' ? daily.data?.class?.label : weekly.data?.class?.label) || 'Class timetable';
  const currentToday = todayIsoIST();
  const isToday = date === currentToday;
  const dayLabel = formatDayLong(date);
  const isSunday = weekdayOfIso(date) === 0;
  const weekStart = weekly.data?.weekStart;
  const weekEnd = weekly.data?.weekEnd;
  const weekRangeLabel = formatWeekRange(weekStart, weekEnd);
  const isThisWeek = Boolean(weekStart && weekEnd && currentToday >= weekStart && currentToday <= weekEnd);
  const totalWeeklySessions = weekly.data?.days?.reduce((acc, d) => acc + (d.slots?.length || 0), 0) || 0;
  const hasWeeklyOverrides = weekly.data?.days?.some((d) => d.slots?.some((s) => s.isOverride)) || false;
  const dailySlots = daily.data?.slots || [];

  const handleToggleDefault = () => (isDefaultClass ? clearDefaultClassId() : setDefaultClassId(classId));
  const handleBack = () => (router.canGoBack() ? router.back() : router.replace('/timetables'));
  const openDetails = (slot, dayOverride) => {
    setSelectedSlot(slot);
    setSelectedSlotDay(dayOverride || dayLabel);
  };
  const matrix = useWeeklyMatrixParts({ weeklyData: weekly.data, onOpen: openDetails, todayIso: currentToday });
  const showWeekGrid = viewMode === 'week' && activeStatus === 'ready' && totalWeeklySessions > 0;
  // Children: topBar(0), header(1), [loading/error/notFound/empty states], summary+banner, matrix header (sticky), body, bottom.
  // Only the week-grid branch renders, so the matrix header is child #3.
  const weekHeaderIndex = 3;

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground opacity={0.15} />
      <ScrollView
        testID="timetable-screen"
        stickyHeaderIndices={showWeekGrid ? [1, weekHeaderIndex] : [1]}
        contentContainerStyle={styles.page}
        refreshControl={<RefreshControl refreshing={active.isRefetching} onRefresh={() => active.refetch()} colors={[colors.saffron]} />}
      >
        {/* Top bar */}
        <View style={styles.topBar}>
          <Pressable accessibilityRole="button" onPress={handleBack} hitSlop={8}>
            <Text style={styles.backLink}>← Back</Text>
          </Pressable>
          <View style={styles.topActions}>
            <Pressable
              testID="toggle-default-class"
              accessibilityRole="button"
              accessibilityState={{ selected: isDefaultClass }}
              accessibilityHint={isDefaultClass ? 'Remove as default startup class' : 'Open this class automatically next time'}
              onPress={handleToggleDefault}
              style={[styles.starBtn, isDefaultClass && styles.starBtnOn]}
            >
              <Text style={{ fontSize: 16, color: isDefaultClass ? colors.defaultStarBorder : colors.defaultStarIdle }}>{isDefaultClass ? '★' : '☆'}</Text>
              <Text style={[styles.starText, isDefaultClass && { color: colors.defaultStarText }]}>{isDefaultClass ? 'Default class' : 'Mark as default'}</Text>
            </Pressable>
            <ViewToggle
              value={viewMode}
              onChange={setViewMode}
              options={[
                { value: 'day', label: 'Day view' },
                { value: 'week', label: 'Entire week' },
              ]}
            />
          </View>
        </View>

        {/* Sticky header */}
        <View style={styles.header}>
          <View style={styles.metaBadges}>
            <Kicker style={{ marginBottom: 0 }}>{viewMode === 'day' ? 'Daily schedule' : 'Weekly schedule'}</Kicker>
            {viewMode === 'day' && isToday ? <Badge kind="today">Today</Badge> : null}
            {viewMode === 'week' && isThisWeek ? <Badge kind="today">This week</Badge> : null}
          </View>
          <Text style={styles.h1} accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit>
            {classLabel}
          </Text>
          <Text style={styles.weekday}>{viewMode === 'day' ? dayLabel : weekRangeLabel || 'Full week schedule'}</Text>

          <View style={styles.controls}>
            <View style={styles.navButtons}>
              <Pressable accessibilityRole="button" accessibilityLabel={viewMode === 'day' ? 'Previous day' : 'Previous week'} onPress={() => setDate((c) => shiftIsoDate(c, viewMode === 'day' ? -1 : -7))} style={styles.navBtn}>
                <Text style={styles.navBtnText}>‹</Text>
              </Pressable>
              {viewMode === 'day' && !isToday ? (
                <Pressable accessibilityRole="button" onPress={() => setDate(todayIsoIST())} style={styles.todayBtn}>
                  <Text style={styles.todayBtnText}>Today</Text>
                </Pressable>
              ) : null}
              {viewMode === 'week' && weekStart && !isThisWeek ? (
                <Pressable accessibilityRole="button" onPress={() => setDate(todayIsoIST())} style={styles.todayBtn}>
                  <Text style={styles.todayBtnText}>This week</Text>
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="button" accessibilityLabel={viewMode === 'day' ? 'Next day' : 'Next week'} onPress={() => setDate((c) => shiftIsoDate(c, viewMode === 'day' ? 1 : 7))} style={styles.navBtn}>
                <Text style={styles.navBtnText}>›</Text>
              </Pressable>
            </View>
            <DateTimeField
              label={viewMode === 'day' ? 'Schedule date' : 'Reference date'}
              uppercaseLabel
              mode="date"
              value={date}
              onChange={(v) => v && setDate(v)}
              style={{ flex: 1, marginBottom: 0 }}
              testID="schedule-date"
            />
          </View>
        </View>

        {/* Content */}
        {activeStatus === 'loading' ? <TimetableSkeleton rows={5} /> : null}

        {activeStatus === 'error' ? (
          <ScheduleState variant="error" kicker="Connection error" title="The timetable could not be reached." message="Check your network connection and try again." testID="timetable-error">
            <Button title="Retry loading" onPress={() => active.refetch()} />
          </ScheduleState>
        ) : null}

        {activeStatus === 'notFound' ? (
          <ScheduleState kicker="Class unavailable" title="We couldn’t find this class." message="The link may be out of date. Return to the class list and choose a published timetable.">
            <Button title="Browse classes" onPress={() => router.replace('/timetables')} />
          </ScheduleState>
        ) : null}

        {viewMode === 'day' && activeStatus === 'ready' && (isSunday || dailySlots.length === 0) ? (
          <ScheduleState
            icon={isSunday ? '☀' : '📅'}
            kicker={isSunday ? 'Sunday' : 'No sessions listed'}
            title={isSunday ? 'No teaching is scheduled today.' : 'The day is clear.'}
            message={
              isSunday
                ? 'Academic timetable runs Monday through Saturday. Look ahead or toggle to Entire Week to view scheduled classes.'
                : 'No recurring or override sessions have been scheduled for this date. Check another date or switch to Entire Week.'
            }
            testID="day-empty"
          >
            {isSunday ? (
              <Button title="View Monday schedule →" onPress={() => setDate((c) => shiftIsoDate(c, 1))} />
            ) : (
              <Button title="View entire week →" onPress={() => setViewMode('week')} />
            )}
            <Button variant="secondary" title="Choose another class" onPress={() => router.navigate('/timetables')} />
          </ScheduleState>
        ) : null}

        {viewMode === 'day' && activeStatus === 'ready' && !isSunday && dailySlots.length > 0 ? (
          <View>
            <View style={styles.summaryBar}>
              <Text style={styles.scheduleCount}>
                <Text style={styles.countB}>{dailySlots.length}</Text> {dailySlots.length === 1 ? 'session' : 'sessions'} in order of start time · Tap any session for faculty profile & details
              </Text>
              {dailySlots.some((s) => s.isOverride) ? <OverrideLegend /> : null}
            </View>
            <TimetableGrid slots={dailySlots} onOpen={(slot) => openDetails(slot, dayLabel)} isToday={isToday} />
          </View>
        ) : null}

        {viewMode === 'week' && activeStatus === 'ready' && totalWeeklySessions === 0 ? (
          <ScheduleState
            icon="📅"
            kicker="Empty week"
            title="No teaching sessions scheduled for this week."
            message={`There are no classes found in the weekly timetable for the week of ${weekStart} to ${weekEnd}.`}
          >
            <Button title="Go to current week" onPress={() => setDate(todayIsoIST())} />
            <Button variant="secondary" title="Choose another class" onPress={() => router.navigate('/timetables')} />
          </ScheduleState>
        ) : null}

        {showWeekGrid ? (
          <View style={styles.summaryBar}>
            <Text style={styles.scheduleCount}>
              <Text style={styles.countB}>{totalWeeklySessions}</Text> total {totalWeeklySessions === 1 ? 'session' : 'sessions'} across Monday – Saturday · Tap any class card for full faculty profile & room info
            </Text>
            {hasWeeklyOverrides ? <OverrideLegend /> : null}
            <View style={{ marginTop: 14 }}>
              <WeeklyBanner weeklyData={weekly.data} />
            </View>
          </View>
        ) : null}
        {showWeekGrid ? <View style={[matrixFrames.header, { marginTop: 20 }]}>{matrix.header}</View> : null}
        {showWeekGrid ? <View style={matrixFrames.body}>{matrix.body}</View> : null}
        {showWeekGrid ? (
          <View style={{ marginTop: 12 }}>
            <WeeklyBottom weeklyData={weekly.data} />
          </View>
        ) : null}
      </ScrollView>

      <FacultyDetailsSheet slot={selectedSlot} day={selectedSlotDay || dayLabel} onClose={() => setSelectedSlot(null)} />
    </View>
  );
}

function OverrideLegend() {
  return (
    <View style={styles.legend}>
      <View style={styles.legendDot} />
      <Text style={styles.legendText}>Contains date-specific override</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingTop: 27, paddingHorizontal: 12, paddingBottom: 56 },
  topBar: { gap: 14, marginBottom: 20 },
  topActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  backLink: { color: colors.saffronDark, fontSize: 13.3, fontWeight: weights.heavy },
  starBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 13, borderRadius: 3, borderWidth: 1, borderColor: '#cbbda8', backgroundColor: colors.white },
  starBtnOn: { borderColor: colors.defaultStarBorder, backgroundColor: colors.defaultStarBg },
  starText: { color: '#3d362e', fontWeight: weights.semibold, fontSize: 13.4 },
  header: { backgroundColor: colors.stickyHeaderBg, paddingTop: 16, paddingBottom: 22, borderBottomWidth: 2, borderBottomColor: colors.ink, gap: 6, marginBottom: 4 },
  metaBadges: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  h1: { color: colors.ink, fontFamily: fonts.display, fontSize: 40, fontWeight: weights.bold, letterSpacing: -2.4, lineHeight: 40, marginTop: 6 },
  weekday: { marginTop: 6, color: colors.muted, fontSize: 16, fontWeight: weights.semibold },
  controls: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginTop: 14 },
  navButtons: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  navBtn: { width: 34, height: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.inputBorder, backgroundColor: colors.paperLight },
  navBtnText: { color: colors.ink, fontSize: 20, fontWeight: weights.bold },
  todayBtn: { height: 48, paddingHorizontal: 10, justifyContent: 'center', backgroundColor: colors.success, borderWidth: 1, borderColor: colors.successDark },
  todayBtnText: { color: colors.white, fontSize: 11.5, fontWeight: weights.heavy, letterSpacing: 0.6, textTransform: 'uppercase' },
  summaryBar: { marginTop: 22, marginBottom: 14, gap: 8 },
  scheduleCount: { color: colors.muted, fontSize: 13.3, fontWeight: weights.semibold, lineHeight: 19 },
  countB: { color: colors.saffronDark, fontSize: 16, fontWeight: weights.heavy },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  legendDot: { width: 10, height: 10, backgroundColor: colors.overrideBg, borderWidth: 1, borderColor: colors.overrideBorder },
  legendText: { color: colors.overrideText, fontSize: 12.5, fontWeight: weights.bold },
});
