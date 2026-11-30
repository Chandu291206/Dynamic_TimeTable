/** Port of components/FacultyDetailsDialog.jsx as a bottom sheet (the web's own <600px layout). */
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, weights } from '../theme';
import FacultyAvatar from './FacultyAvatar';
import Sheet from './Sheet';
import { Badge } from './ui';

export default function FacultyDetailsSheet({ slot, day, onClose }) {
  const faculty = slot?.faculty;
  const fields = [
    ['Staff ID', faculty?.staffId],
    ['Designation', faculty?.designation],
    ['Department', faculty?.department],
    ['Qualification', faculty?.qualification],
    ['Email', faculty?.email],
  ].filter(([, value]) => value);

  return (
    <Sheet visible={Boolean(slot)} onClose={onClose} eyebrow="Faculty & session" testID="faculty-sheet">
      {slot ? (
        <>
          <View style={styles.profile}>
            <FacultyAvatar faculty={faculty} size="large" />
            <View style={{ flex: 1 }}>
              <Text style={styles.name} accessibilityRole="header">
                {faculty?.name || 'Faculty to be announced'}
              </Text>
              {faculty?.designation ? <Text style={styles.designation}>{faculty.designation}</Text> : null}
            </View>
          </View>
          <View style={styles.details}>
            <Row label="Subject" value={slot.subject?.name || '---'} />
            <Row label="Session" value={`${day} · ${slot.startTime} – ${slot.endTime}`} />
            {slot.room ? <Row label="Room" value={String(slot.room)} /> : null}
            {slot.batchBFaculty ? <Row label="Batch B" value={slot.batchBFaculty.name} /> : null}
            {fields.map(([label, value]) =>
              label === 'Email' ? (
                <Row key={label} label={label} value={value} onPress={() => Linking.openURL(`mailto:${value}`)} />
              ) : (
                <Row key={label} label={label} value={value} />
              )
            )}
            {faculty?.profileSourceUrl ? (
              <Row label="Web Profile" value="🔗 View Official Web Profile ↗" onPress={() => Linking.openURL(faculty.profileSourceUrl)} link />
            ) : null}
            {slot.isOverride ? (
              <View style={[styles.row, styles.overrideRow]}>
                <Text style={styles.dt}>Schedule note</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Badge kind="override">Override</Badge>
                  <Text style={styles.dd}>Updated for this date</Text>
                </View>
              </View>
            ) : null}
          </View>
        </>
      ) : null}
    </Sheet>
  );
}

function Row({ label, value, onPress, link }) {
  const content = <Text style={[styles.dd, (onPress || link) && styles.link]}>{value}</Text>;
  return (
    <View style={styles.row}>
      <Text style={styles.dt}>{label}</Text>
      {onPress ? (
        <Pressable accessibilityRole="link" onPress={onPress}>
          {content}
        </Pressable>
      ) : (
        content
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingBottom: 24, borderBottomWidth: 1, borderBottomColor: colors.line },
  name: { color: colors.ink, fontFamily: fonts.display, fontSize: 28.8, fontWeight: weights.bold, letterSpacing: -1.3, lineHeight: 29 },
  designation: { marginTop: 8, color: colors.muted, fontSize: 14 },
  details: { marginTop: 24, gap: 16 },
  row: { gap: 4 },
  overrideRow: { paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.line },
  dt: { color: colors.dtLabel, fontSize: 11.2, fontWeight: weights.heavy, letterSpacing: 1, textTransform: 'uppercase' },
  dd: { color: colors.ink, fontSize: 14.9, fontWeight: weights.semibold },
  link: { color: colors.saffronDark, textDecorationLine: 'underline' },
});
