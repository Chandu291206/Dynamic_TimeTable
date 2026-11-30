/**
 * Port of components/WeeklyTimetableGrid.jsx:
 *  banner (AY / class / w.e.f. / theory hall) → frozen-pane matrix → course & faculty directory →
 *  room & lab allocations → academic almanac.
 * Mobile changes: multi-period labs render as ONE merged cell (web repeats the lab in each column);
 * today's current period is outlined (web only highlights the row).
 */
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, shadows, weights } from '../theme';
import { formatDateShort, formatDayLong, formatEffectiveDate } from '../utils/format';
import { parseTheoryRoomInfo } from '../shared/roomUtils';
import { buildDayRow, buildEffectivePeriods, isSlotCurrent } from '../utils/timetable';
import FacultyAvatar from './FacultyAvatar';
import { cellStyles, matrixFrames, useMatrixParts } from './MatrixGrid';
import { useIstMinutes } from './TimetableGrid';
import { Badge } from './ui';

const ALMANAC = [
  { event: 'Commencement of Semester Classwork', timeline: 'July 2026' },
  { event: 'I Spell of Instructions', timeline: '8 Weeks' },
  { event: 'I Mid-term Examinations', timeline: '3 Days' },
  { event: 'II Spell of Instructions (incl. Vacation)', timeline: '9 Weeks' },
  { event: 'II Mid-term Examinations', timeline: '3 Days' },
  { event: 'Preparation Holidays & Semester End Exams', timeline: '3 Weeks' },
];

export function WeeklyBanner({ weeklyData }) {
  const classInfo = weeklyData?.class;
  const classroom = weeklyData?.classroom || classInfo?.classroom;
  const theoryInfo = parseTheoryRoomInfo(classroom?.theory, 'Room 1302');
  return (
    <View style={styles.banner}>
      <Text style={styles.bannerTitle}>{classInfo?.label || 'College Class Timetable'}</Text>
      <View style={styles.bannerRow}>
        <View style={styles.bannerItem}>
          <Text style={styles.bannerKicker}>Academic Year</Text>
          <Text style={styles.bannerValue}>AY : 2026 - 27</Text>
        </View>
        <View style={styles.bannerItem}>
          <Text style={styles.bannerKicker}>w.e.f.</Text>
          <Text style={styles.bannerValue}>{formatEffectiveDate(weeklyData?.weekStart)}</Text>
        </View>
        <View style={styles.bannerItem}>
          <Text style={styles.bannerKicker}>Theory Hall</Text>
          <Text style={styles.bannerValue}>{theoryInfo.defaultRoom}</Text>
          {theoryInfo.dayVariations.length > 0 ? (
            <View style={styles.altBadge}>
              <Text style={styles.altBadgeText}>+{theoryInfo.dayVariations.length} alt day</Text>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** Weekly matrix as { header, body } parts (header can be made sticky by the screen). */
export function useWeeklyMatrixParts({ weeklyData, onOpen, todayIso }) {
  const periods = buildEffectivePeriods(weeklyData);
  const days = weeklyData?.days || [];
  const minutes = useIstMinutes(days.some((d) => d.date === todayIso));

  const columns = periods.map((p, i) => ({
    key: `${p.startTime}-${p.endTime}-${i}`,
    isLunch: p.isLunch,
    label: p.isLunch ? 'LUNCH' : `PERIOD ${p.period || i + 1}`,
    time: `${p.startTime} - ${p.endTime}`,
    sub: p.isLunch ? 'Break' : undefined,
  }));

  const todayRow = days.find((d) => d.date === todayIso);
  const currentCol = todayRow ? periods.findIndex((p) => isSlotCurrent(p, minutes)) : -1;

  const rows = days.map((dayObj) => {
    const isToday = dayObj.date === todayIso;
    const fullDayLabel = formatDayLong(dayObj.date, dayObj.dayName);
    const cells = buildDayRow(dayObj.slots || [], periods).map((c) => ({
      key: `${dayObj.day}-${c.startIndex}`,
      startIndex: c.startIndex,
      span: c.span,
      render: () => {
        if (c.type === 'lunch') {
          return (
            <View style={cellStyles.lunch}>
              <Text style={cellStyles.lunchLabel}>LUNCH</Text>
            </View>
          );
        }
        if (c.type === 'empty') {
          return (
            <View style={cellStyles.empty}>
              <Text style={cellStyles.emptyDash}>—</Text>
            </View>
          );
        }
        const slot = c.slot;
        const isCurrent = isToday && isSlotCurrent(slot, minutes);
        const subjectShortform = slot.subject?.code || slot.subject?.name || '---';
        const subjectFullName = slot.subject?.name || slot.subject?.code || '';
        const facultyName = slot.faculty?.name || '';
        return (
          <Pressable
            testID={`matrix-slot-${dayObj.day}-${slot.startTime}`}
            accessibilityRole="button"
            accessibilityLabel={`${subjectFullName}, ${slot.startTime} to ${slot.endTime}, faculty ${facultyName || 'TBA'}`}
            onPress={() => onOpen(slot, fullDayLabel)}
            style={({ pressed }) => [cellStyles.td, slot.isOverride && cellStyles.override, isCurrent && cellStyles.current, pressed && cellStyles.pressed]}
          >
            <View style={cellStyles.slotRow}>
              <View style={cellStyles.avatarWrap}>
                <FacultyAvatar faculty={slot.faculty} size="cell" />
              </View>
              <View style={cellStyles.beside}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
                  <Text style={cellStyles.subject} numberOfLines={2}>
                    {subjectShortform}
                  </Text>
                  {slot.subject?.electiveTag ? <Badge kind="elective">{slot.subject.electiveTag}</Badge> : null}
                </View>
                <Text style={cellStyles.faculty} numberOfLines={1}>
                  {facultyName || 'TBA'}
                </Text>
                {c.span > 1 ? <Text style={cellStyles.meta}>{c.span} periods · {slot.startTime}–{slot.endTime}</Text> : null}
                {slot.batchBFaculty ? (
                  <Text style={cellStyles.meta} numberOfLines={1}>
                    Batch B: {slot.batchBFaculty.name}
                  </Text>
                ) : null}
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  {isCurrent ? <Badge kind="now">Now</Badge> : null}
                  {slot.isOverride ? <Badge kind="override">Override</Badge> : null}
                </View>
              </View>
            </View>
          </Pressable>
        );
      },
    }));
    return { key: `${dayObj.day}-${dayObj.date}`, dayName: dayObj.dayName, date: formatDateShort(dayObj.date), isToday, cells };
  });

  return useMatrixParts({ testID: 'weekly-matrix', periods: columns, rows, initialColumn: currentCol });
}

export function WeeklyMatrix(props) {
  const { header, body } = useWeeklyMatrixParts(props);
  return (
    <View>
      <View style={matrixFrames.header}>{header}</View>
      <View style={matrixFrames.body}>{body}</View>
    </View>
  );
}

function BottomCard({ title, count, children }) {
  return (
    <View style={styles.bottomCard}>
      <View style={styles.bottomHeader}>
        <Text style={styles.bottomTitle}>{title}</Text>
        <Text style={styles.bottomCount}>{count}</Text>
      </View>
      {children}
    </View>
  );
}

export function WeeklyBottom({ weeklyData }) {
  const courses = weeklyData?.courses || [];
  const classroom = weeklyData?.classroom || weeklyData?.class?.classroom;
  const theoryInfo = parseTheoryRoomInfo(classroom?.theory, 'Room 1302');
  const labEntries = Object.entries(classroom?.labs || {}).filter(([, r]) => Boolean(r));

  return (
    <View style={{ gap: 20, marginTop: 12 }}>
      <BottomCard title="Course & Faculty Directory" count={`${courses.length} ${courses.length === 1 ? 'course' : 'courses'} listed`}>
        {courses.length === 0 ? (
          <Text style={styles.empty}>No course assignments available.</Text>
        ) : (
          courses.map((course, idx) => {
            const fullName = course.course_name || course.name || course.shortform || '---';
            const shortform = course.shortform || course.code || '';
            return (
              <View key={course.id || `${course.name}-${idx}`} style={[styles.dirRow, idx === courses.length - 1 && { borderBottomWidth: 0 }]}>
                <View style={styles.dirTitleWrap}>
                  <Text style={styles.dirCourse}>{fullName}</Text>
                  {shortform && shortform !== fullName ? <Badge kind="shortform">{shortform}</Badge> : null}
                  {course.electiveTag ? <Badge kind="elective">{course.electiveTag}</Badge> : null}
                </View>
                <View style={styles.dirFacultyRow}>
                  {course.faculty ? (
                    <>
                      <FacultyAvatar faculty={course.faculty} size="small" />
                      {course.faculty.profileSourceUrl ? (
                        <Text style={styles.facultyLink} onPress={() => Linking.openURL(course.faculty.profileSourceUrl)} accessibilityRole="link">
                          {course.faculty.name} ↗
                        </Text>
                      ) : (
                        <Text style={styles.dirFaculty}>{course.faculty.name}</Text>
                      )}
                      {course.faculty.staffId ? (
                        <Text style={styles.staffId}>ID: {course.faculty.staffId}</Text>
                      ) : course.faculty.designation ? (
                        <Text style={styles.dirMeta}>{course.faculty.designation}</Text>
                      ) : null}
                    </>
                  ) : (
                    <Text style={styles.dirMuted}>To be announced</Text>
                  )}
                </View>
              </View>
            );
          })
        )}
      </BottomCard>

      {labEntries.length > 0 || theoryInfo.dayVariations.length > 0 || classroom?.class_coordinator ? (
        <BottomCard title="Room & Laboratory Allocations" count="Venue Directory">
          <RoomRow name="Theory Lecture Hall" pill={theoryInfo.defaultRoom} kind="primary" note="Primary Theory Hall (Standard)" bold />
          {theoryInfo.dayVariations.map((v) => (
            <RoomRow key={v.day} name={`Theory (${v.day})`} pill={v.room} kind="alt" note={`${v.day}s only (Special Allocation)`} />
          ))}
          {labEntries.map(([labName, labRoom]) => (
            <RoomRow key={labName} name={labName} pill={`Room ${labRoom}`} kind="lab" note="Practical Laboratory Venue" bold />
          ))}
          {classroom?.class_coordinator || classroom?.year_coordinator ? (
            <View style={styles.coords}>
              {classroom.class_coordinator ? (
                <Text style={styles.coordChip}>
                  <Text style={styles.coordRole}>CLASS COORDINATOR: </Text>
                  <Text style={styles.coordName}>{classroom.class_coordinator}</Text>
                </Text>
              ) : null}
              {classroom.year_coordinator ? (
                <Text style={styles.coordChip}>
                  <Text style={styles.coordRole}>YEAR COORDINATOR: </Text>
                  <Text style={styles.coordName}>{classroom.year_coordinator}</Text>
                </Text>
              ) : null}
            </View>
          ) : null}
        </BottomCard>
      ) : null}

      <BottomCard title="Academic Almanac & Schedule" count="Semester Milestones">
        {ALMANAC.map((entry, idx) => (
          <View key={idx} style={[styles.almanacRow, idx === ALMANAC.length - 1 && { borderBottomWidth: 0 }]}>
            <Text style={styles.almanacEvent}>{entry.event}</Text>
            <Text style={styles.almanacTimeline}>{entry.timeline}</Text>
          </View>
        ))}
      </BottomCard>
    </View>
  );
}

function RoomRow({ name, pill, kind, note, bold }) {
  const pillStyle = kind === 'primary' ? styles.pillPrimary : kind === 'alt' ? styles.pillAlt : styles.pillLab;
  const pillText = kind === 'primary' ? { color: colors.white } : kind === 'alt' ? { color: '#b04416' } : { color: '#1a4f9c' };
  return (
    <View style={styles.dirRow}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Text style={[styles.roomName, bold && { fontWeight: weights.heavy }]}>{name}</Text>
        <View style={[styles.pill, pillStyle]}>
          <Text style={[styles.pillText, pillText]}>{pill}</Text>
        </View>
      </View>
      <Text style={styles.roomNote}>{note}</Text>
    </View>
  );
}

export default function WeeklyTimetableGrid({ weeklyData, onOpen, todayIso }) {
  return (
    <View style={{ gap: 24, marginTop: 16 }}>
      <WeeklyBanner weeklyData={weeklyData} />
      <WeeklyMatrix weeklyData={weeklyData} onOpen={onOpen} todayIso={todayIso} />
      <WeeklyBottom weeklyData={weeklyData} />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { backgroundColor: '#0f1e36', borderWidth: 1, borderColor: '#0a1424', paddingVertical: 13, paddingHorizontal: 18, gap: 10, ...shadows.medium, marginRight: 4 },
  bannerTitle: { color: colors.white, fontFamily: fonts.display, fontSize: 18.4, fontWeight: weights.heavy, letterSpacing: -0.4 },
  bannerRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 8 },
  bannerItem: { gap: 2 },
  bannerKicker: { color: '#9cb3d5', fontSize: 10.4, fontWeight: weights.bold, letterSpacing: 0.8, textTransform: 'uppercase' },
  bannerValue: { color: '#ffd9a8', fontSize: 13.1, fontWeight: weights.heavy, letterSpacing: 0.5 },
  altBadge: { alignSelf: 'flex-start', marginTop: 2, paddingHorizontal: 6, paddingVertical: 1, backgroundColor: '#fdf0e6', borderWidth: 1, borderColor: '#f2bb9e', borderRadius: 2 },
  altBadgeText: { color: '#b04416', fontSize: 10.4, fontWeight: weights.heavy, textTransform: 'uppercase' },
  bottomCard: { backgroundColor: colors.paperLight, borderWidth: 1, borderColor: colors.line, ...shadows.medium, marginRight: 4 },
  bottomHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 13, paddingHorizontal: 16, backgroundColor: '#f1ebd9', borderBottomWidth: 1, borderBottomColor: colors.line },
  bottomTitle: { flex: 1, color: colors.ink, fontFamily: fonts.display, fontSize: 17.6, fontWeight: weights.heavy, letterSpacing: -0.35 },
  bottomCount: { color: '#7b7465', fontSize: 11.5, fontWeight: weights.bold, letterSpacing: 0.6, textTransform: 'uppercase' },
  empty: { textAlign: 'center', padding: 24, color: '#9c9483' },
  dirRow: { paddingVertical: 11, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#ebd9c5', gap: 7 },
  dirTitleWrap: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  dirCourse: { color: colors.ink, fontFamily: fonts.display, fontSize: 14.7, fontWeight: weights.heavy },
  dirFacultyRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  dirFaculty: { color: colors.ink, fontSize: 13.1, fontWeight: weights.semibold },
  facultyLink: { color: colors.saffronDark, fontSize: 13.1, fontWeight: weights.bold, textDecorationLine: 'underline' },
  staffId: { paddingHorizontal: 6, paddingVertical: 2, backgroundColor: '#eae1cd', borderWidth: 1, borderColor: '#d5c8b2', borderRadius: 3, fontFamily: fonts.mono, fontWeight: weights.bold, fontSize: 11.8, color: colors.ink },
  dirMeta: { color: colors.muted, fontWeight: weights.semibold, fontSize: 12.5 },
  dirMuted: { color: '#9c9483', fontStyle: 'italic' },
  roomName: { flex: 1, color: colors.ink, fontSize: 13.3, fontWeight: weights.bold },
  roomNote: { color: '#5d6676', fontSize: 12.2, fontStyle: 'italic' },
  pill: { paddingVertical: 3, paddingHorizontal: 9, borderRadius: 3 },
  pillPrimary: { backgroundColor: colors.ink },
  pillAlt: { backgroundColor: '#fdf0e6', borderWidth: 1, borderColor: '#f2bb9e' },
  pillLab: { backgroundColor: '#eaf1fb', borderWidth: 1, borderColor: '#c9daf8' },
  pillText: { fontSize: 12.5, fontWeight: weights.heavy, letterSpacing: 0.25 },
  coords: { gap: 8, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: '#f7f1e4', borderTopWidth: 1, borderTopColor: colors.line },
  coordChip: { fontSize: 12.5 },
  coordRole: { color: '#6d6657', fontWeight: weights.bold, fontSize: 11.2, letterSpacing: 0.45 },
  coordName: { color: colors.ink, fontWeight: weights.heavy },
  almanacRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 11, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#ebd9c5' },
  almanacEvent: { flex: 1, color: colors.ink, fontWeight: weights.bold, fontSize: 13.1 },
  almanacTimeline: { color: colors.saffronDark, fontWeight: weights.semibold, fontSize: 13.1 },
});
