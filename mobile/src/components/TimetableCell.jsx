/** Port of components/TimetableCell.jsx (phone breakpoint sizing). */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, weights } from '../theme';
import { isLunchSlot } from '../utils/timetable';
import FacultyAvatar from './FacultyAvatar';
import { Badge } from './ui';

export default function TimetableCell({ slot, onOpen, isCurrent = false }) {
  const isLunch = isLunchSlot(slot);
  const subject = isLunch ? 'LUNCH ' : slot.subject?.code || slot.subject?.name || '---';
  const subjectFullName = isLunch ? 'Lunch Break' : slot.subject?.name || slot.subject?.code || '';
  const faculty = isLunch ? '' : slot.faculty?.name || 'TBA';
  const time = `${slot.startTime} – ${slot.endTime}`;

  return (
    <Pressable
      testID={`timetable-cell-${slot.startTime}`}
      accessibilityRole="button"
      accessibilityState={{ disabled: isLunch }}
      accessibilityLabel={`${isCurrent ? 'Now in session: ' : ''}${time}, ${subjectFullName || subject}, ${faculty}.${isLunch ? '' : ' View class details'}`}
      disabled={isLunch}
      onPress={() => (!isLunch && onOpen ? onOpen(slot) : undefined)}
      style={({ pressed }) => [
        styles.cell,
        slot.isOverride && styles.override,
        isLunch && styles.lunch,
        isCurrent && styles.current,
        pressed && { backgroundColor: '#fffdf7' },
      ]}
    >
      <View style={[styles.avatarWrap, isLunch && styles.avatarWrapLunch]}>
        {isLunch ? <Text style={styles.lunchGlyph}>🍽️</Text> : <FacultyAvatar faculty={slot.faculty} size="cell" />}
      </View>
      <View style={styles.beside}>
        <View style={styles.topMeta}>
          <Text style={styles.timeTag}>{time}</Text>
          {isCurrent ? <Badge kind="now">Now</Badge> : null}
          {slot.isOverride ? <Badge kind="override">Override</Badge> : null}
        </View>
        <View style={styles.subjectWrap}>
          <Text style={styles.subject}>{subject}</Text>
          {slot.subject?.electiveTag ? <Badge kind="elective">{slot.subject.electiveTag}</Badge> : null}
        </View>
        {faculty ? <Text style={styles.faculty}>{faculty}</Text> : null}
        {slot.room && !isLunch ? <Text style={styles.room}>Room {String(slot.room).replace(/^Room\s*/i, '')}</Text> : null}
      </View>
      {!isLunch ? <Text style={styles.arrow}>↗</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cell: { flex: 1, minHeight: 120, flexDirection: 'row', alignItems: 'stretch', backgroundColor: colors.white, overflow: 'hidden' },
  override: { experimental_backgroundImage: `linear-gradient(90deg, ${colors.overrideCellTint} 0%, #ffffff 60%)` },
  lunch: { backgroundColor: colors.lunchBg },
  current: { borderLeftWidth: 4, borderLeftColor: colors.saffron, backgroundColor: 'rgba(255,253,247,0.95)' },
  avatarWrap: { width: 84, backgroundColor: colors.avatarCellBg, borderRightWidth: 1, borderRightColor: colors.line },
  avatarWrapLunch: { alignItems: 'center', justifyContent: 'center', experimental_backgroundImage: 'linear-gradient(135deg, #e8dfcf 0%, #f6efe4 100%)' },
  lunchGlyph: { fontSize: 32 },
  beside: { flex: 1, justifyContent: 'center', paddingVertical: 16, paddingLeft: 14, paddingRight: 34, gap: 5 },
  topMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  timeTag: { color: colors.saffronDark, fontSize: 12, fontWeight: weights.heavy, letterSpacing: 0.6, textTransform: 'uppercase' },
  subjectWrap: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  subject: { color: colors.ink, fontFamily: fonts.display, fontSize: 19.2, fontWeight: weights.bold, letterSpacing: -0.6, lineHeight: 21 },
  faculty: { color: colors.facultyText, fontSize: 14, fontWeight: weights.bold },
  room: { color: '#7a7064', fontSize: 12, fontWeight: weights.semibold },
  arrow: { position: 'absolute', right: 14, bottom: 14, color: colors.saffron, fontSize: 18.4, fontWeight: weights.heavy },
});
