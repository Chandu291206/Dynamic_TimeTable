/**
 * Port of components/cr/OverrideForm.jsx.
 * Same fields, defaults, client validation messages and API error handling. Additions: Batch B faculty
 * and Room — both already accepted by POST /api/cr/overrides (createOverrideSchema) but not exposed on
 * the web form. The <datalist> of common times becomes tappable quick-time chips.
 */
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { createCROverride } from '../../api/cr';
import { colors, fonts, shadows, weights } from '../../theme';
import { todayIsoIST } from '../../utils/ist';
import { validateOverrideForm } from '../../utils/timetable';
import DateTimeField from '../DateTimeField';
import Select from '../Select';
import { Alert, Button, FieldLabel, TextField } from '../ui';

export const STANDARD_TIMES = ['09:00', '09:50', '10:40', '11:30', '12:20', '13:10', '14:00', '14:50', '15:40', '16:30'];

function facultyOptions(faculty) {
  return faculty.map((fac) => ({
    value: fac.id,
    label: `${fac.name} ${fac.staffId ? `— ${fac.staffId}` : ''} ${fac.department ? `(${fac.department})` : ''}`.replace(/\s+/g, ' ').trim(),
  }));
}

export default function OverrideForm({ subjects = [], faculty = [], onCreated }) {
  const [date, setDate] = useState(todayIsoIST);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('09:50');
  const [subjectId, setSubjectId] = useState('');
  const [facultyId, setFacultyId] = useState('');
  const [batchBFacultyId, setBatchBFacultyId] = useState('');
  const [room, setRoom] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [clientErrors, setClientErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const handleSubmit = async () => {
    setApiError('');
    setSuccessMessage('');
    const errors = validateOverrideForm({ date, startTime, endTime });
    setClientErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      const payload = {
        date,
        startTime,
        endTime,
        subjectId: subjectId ? Number(subjectId) : null,
        facultyId: facultyId ? Number(facultyId) : null,
        batchBFacultyId: batchBFacultyId ? Number(batchBFacultyId) : null,
        room: room.trim() ? room.trim() : null,
      };
      const created = await createCROverride(payload);
      setSuccessMessage(`Override created successfully for ${created.date} (${created.startTime} – ${created.endTime}).`);
      onCreated?.(created);
    } catch (err) {
      setApiError(err.message || 'Failed to create override.');
    } finally {
      setSubmitting(false);
    }
  };

  const facOpts = facultyOptions(faculty);

  return (
    <View style={styles.card} testID="override-form">
      <Text style={styles.title}>Create Timetable Override</Text>
      <Text style={styles.subtitle}>Propose an adjustment for your class. Overrides must overlap at least one scheduled class session.</Text>

      {successMessage ? <Alert type="success">{successMessage}</Alert> : null}
      {apiError ? (
        <Alert type="error" testID="override-api-error">
          {apiError}
        </Alert>
      ) : null}

      <DateTimeField
        testID="override-date"
        label="Date *"
        mode="date"
        value={date}
        disabled={submitting}
        error={clientErrors.date}
        onChange={(v) => {
          setDate(v);
          setClientErrors((prev) => ({ ...prev, date: '' }));
        }}
      />

      <View style={styles.row}>
        <DateTimeField
          testID="override-start"
          label="Start Time *"
          mode="time"
          value={startTime}
          disabled={submitting}
          error={clientErrors.startTime}
          style={{ flex: 1 }}
          onChange={(v) => {
            setStartTime(v);
            setClientErrors((prev) => ({ ...prev, startTime: '', endTime: '' }));
          }}
        />
        <DateTimeField
          testID="override-end"
          label="End Time *"
          mode="time"
          value={endTime}
          disabled={submitting}
          error={clientErrors.endTime}
          style={{ flex: 1 }}
          onChange={(v) => {
            setEndTime(v);
            setClientErrors((prev) => ({ ...prev, endTime: '' }));
          }}
        />
      </View>
      <FieldLabel hint="(tap to set start, long-press for end)">Common times</FieldLabel>
      <View style={{ marginBottom: 16 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {STANDARD_TIMES.map((t) => (
            <Pressable
              key={t}
              disabled={submitting}
              onPress={() => {
                setStartTime(t);
                setClientErrors((prev) => ({ ...prev, startTime: '', endTime: '' }));
              }}
              onLongPress={() => {
                setEndTime(t);
                setClientErrors((prev) => ({ ...prev, endTime: '' }));
              }}
              style={[styles.chip, (t === startTime || t === endTime) && styles.chipOn]}
              accessibilityRole="button"
              accessibilityLabel={`Start at ${t}`}
              accessibilityHint="Long press to use as end time"
            >
              <Text style={[styles.chipText, (t === startTime || t === endTime) && { color: colors.white }]}>{t}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <Select
        testID="override-subject"
        label="Subject"
        hint="(Optional)"
        value={subjectId}
        onChange={setSubjectId}
        disabled={submitting}
        emptyOption="-- No subject / Self-study --"
        options={subjects.map((sub) => ({ value: sub.id, label: sub.code ? `${sub.code} — ${sub.name}` : sub.name }))}
      />
      <Select
        testID="override-faculty"
        label="Faculty"
        hint="(Optional)"
        value={facultyId}
        onChange={setFacultyId}
        disabled={submitting}
        emptyOption="-- No faculty / TBA --"
        options={facOpts}
      />
      <Select
        testID="override-batchb"
        label="Batch B Faculty"
        hint="(Optional, labs)"
        value={batchBFacultyId}
        onChange={setBatchBFacultyId}
        disabled={submitting}
        emptyOption="-- No Batch B Faculty --"
        options={facOpts.map((o) => (String(o.value) === String(facultyId) ? { ...o, disabled: true, reason: '[Already Batch A]' } : o))}
      />
      <TextField label="Room" hint="(Optional)" value={room} onChangeText={setRoom} placeholder="e.g. 1302 or Lab 3" maxLength={50} editable={!submitting} />

      <Button testID="override-submit" title={submitting ? 'Creating override…' : 'Create Override'} onPress={handleSubmit} disabled={submitting} style={{ marginTop: 8 }} />
    </View>
  );
}


const styles = StyleSheet.create({
  card: { padding: 22, borderWidth: 1, borderColor: colors.panelBorder, borderTopWidth: 5, borderTopColor: colors.saffron, backgroundColor: colors.paperLight, ...shadows.placeholder, marginRight: 8 },
  title: { marginBottom: 6, color: colors.ink, fontFamily: fonts.display, fontSize: 26, fontWeight: weights.bold, letterSpacing: -1, lineHeight: 28 },
  subtitle: { marginBottom: 22, color: colors.muted, fontSize: 14, lineHeight: 21.8 },
  row: { flexDirection: 'row', gap: 12 },
  chip: { paddingVertical: 6, paddingHorizontal: 10, borderWidth: 1, borderColor: '#c0b4a1', backgroundColor: colors.inputBg },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { color: colors.ink, fontSize: 13, fontWeight: weights.bold },
});
