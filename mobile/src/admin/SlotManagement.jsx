/**
 * Port of admin/SlotManagement.jsx. Clash errors (409 CLASH_DETECTED) show the server message plus
 * every entry of `error.clashes` (the web shows only the message).
 */
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { createSlot, deleteSlot, getAdminClasses, getAdminFaculty, getAdminSlots, getAdminSubjects, updateSlot } from '../api/admin';
import { EmptyCard, RowCard, SectionHeader } from '../components/Console';
import DateTimeField from '../components/DateTimeField';
import Select from '../components/Select';
import Sheet from '../components/Sheet';
import { PillTabs } from '../components/YearTabs';
import { Alert, Button, ScheduleState, TextField } from '../components/ui';
import useConfirm from '../hooks/useConfirm';
import useFetchEffect from '../hooks/useFetchEffect';
import { colors, weights } from '../theme';
import { DAY_NAMES } from '../utils/timetable';

const DAYS = DAY_NAMES.map((label, value) => ({ value, label }));
const BLANK = (day) => ({ day, startTime: '09:00', endTime: '09:50', subjectId: '', facultyId: '', batchBFacultyId: '', room: '' });

export function ErrorWithClashes({ error, clashes }) {
  if (!error) return null;
  return (
    <Alert type="error" testID="clash-alert">
      <Text style={{ color: colors.danger, fontWeight: weights.bold, fontSize: 14 }}>{error}</Text>
      {clashes?.length > 0
        ? clashes.filter((c) => c.message !== error).map((c, i) => (
            <Text key={i} style={{ color: colors.danger, fontSize: 13, marginTop: 4 }}>
              • {c.message || JSON.stringify(c)}
            </Text>
          ))
        : null}
    </Alert>
  );
}

export function facultyOption(f) {
  return { value: f.id, label: `${f.name} ${f.staffId ? `— ${f.staffId}` : ''} ${f.department ? `(${f.department})` : ''}`.replace(/\s+/g, ' ').trim() };
}

export default function SlotManagement() {
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedDay, setSelectedDay] = useState(0);
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [clashes, setClashes] = useState([]);
  const [success, setSuccess] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState(null);
  const [formData, setFormData] = useState(BLANK(0));
  const [submitting, setSubmitting] = useState(false);
  const [confirm, confirmDialog] = useConfirm();

  useEffect(() => {
    Promise.all([getAdminClasses(), getAdminSubjects(), getAdminFaculty()])
      .then(([clsRes, subRes, facRes]) => {
        const clsList = clsRes.data || [];
        setClasses(clsList);
        setSubjects(subRes.data || []);
        setFaculty(facRes.data || []);
        if (clsList.length > 0) setSelectedClassId(String(clsList[0].id));
      })
      .catch((err) => setError(err.message || 'Failed to initialize timetable slot management.'));
  }, []);

  const loadSlots = useCallback(async () => {
    if (!selectedClassId) return;
    setLoading(true);
    setError('');
    try {
      const res = await getAdminSlots(selectedClassId);
      setSlots(res.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load timetable slots.');
    } finally {
      setLoading(false);
    }
  }, [selectedClassId]);

  useFetchEffect(loadSlots, [loadSlots]);

  const filteredSlots = slots.filter((slot) => slot.day === selectedDay);

  const handleOpenAdd = () => {
    setEditingSlotId(null);
    setFormData(BLANK(selectedDay));
    setError('');
    setClashes([]);
    setShowForm(true);
  };

  const handleOpenEdit = (slot) => {
    setEditingSlotId(slot.id);
    setFormData({
      day: slot.day,
      startTime: slot.startTime,
      endTime: slot.endTime,
      subjectId: slot.subjectId ? String(slot.subjectId) : '',
      facultyId: slot.facultyId ? String(slot.facultyId) : '',
      batchBFacultyId: slot.batchBFacultyId ? String(slot.batchBFacultyId) : '',
      room: slot.room || '',
    });
    setError('');
    setClashes([]);
    setShowForm(true);
  };

  const handleSaveSlot = async () => {
    if (!selectedClassId) {
      setError('Please select a class.');
      return;
    }
    if (formData.startTime >= formData.endTime) {
      setError('End time must be after start time.');
      return;
    }
    setSubmitting(true);
    setError('');
    setClashes([]);
    setSuccess('');
    try {
      const payload = {
        classId: Number(selectedClassId),
        day: Number(formData.day),
        startTime: formData.startTime,
        endTime: formData.endTime,
        room: formData.room ? formData.room.trim() : null,
        subjectId: formData.subjectId ? Number(formData.subjectId) : null,
        facultyId: formData.facultyId ? Number(formData.facultyId) : null,
        batchBFacultyId: formData.batchBFacultyId ? Number(formData.batchBFacultyId) : null,
      };
      if (editingSlotId) {
        await updateSlot(editingSlotId, payload);
        setSuccess(`Slot updated successfully (${payload.startTime} – ${payload.endTime}).`);
      } else {
        await createSlot(payload);
        setSuccess(`Slot created successfully (${payload.startTime} – ${payload.endTime}).`);
      }
      setShowForm(false);
      await loadSlots();
    } catch (err) {
      setError(err.message || 'Could not save timetable slot.');
      setClashes(err.clashes || []);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSlot = async (slot) => {
    if (!(await confirm({ message: `Delete slot ${slot.startTime} – ${slot.endTime}?`, danger: true, confirmText: 'Delete' }))) return;
    setError('');
    setSuccess('');
    try {
      await deleteSlot(slot.id);
      setSuccess('Slot removed.');
      await loadSlots();
    } catch (err) {
      setError(err.message || 'Could not delete slot.');
    }
  };

  const facultyOpts = faculty.map(facultyOption);

  return (
    <View testID="slot-management">
      <SectionHeader title="Recurring Timetable Slot Management" subtitle="Configure weekly recurring timetable schedules and faculty assignments for each class.">
        <Button title="+ Add Period Slot" onPress={handleOpenAdd} disabled={!selectedClassId} testID="add-slot" />
      </SectionHeader>

      {!showForm ? <ErrorWithClashes error={error} clashes={clashes} /> : null}
      {success ? <Alert type="success">{success}</Alert> : null}

      <Select label="Selected Class:" value={selectedClassId} onChange={setSelectedClassId} options={classes.map((c) => ({ value: c.id, label: c.label }))} testID="slot-class" />
      <View style={{ marginBottom: 18 }}>
        <PillTabs tabs={DAYS.map((d) => ({ id: d.value, label: d.label }))} value={selectedDay} onChange={setSelectedDay} testIDPrefix="slot-day" />
      </View>

      {loading ? (
        <ScheduleState variant="loading" message="Loading slots…" />
      ) : filteredSlots.length === 0 ? (
        <EmptyCard title={`No sessions scheduled for ${DAYS[selectedDay]?.label}`} message='Tap "+ Add Period Slot" to add regular classes to this timetable day.' />
      ) : (
        filteredSlots.map((slot) => (
          <RowCard
            key={slot.id}
            testID={`slot-row-${slot.id}`}
            title={`${slot.startTime} – ${slot.endTime}`}
            lines={[
              ['Subject', slot.subject?.name || '---'],
              ['Faculty', slot.faculty?.name || 'TBA'],
              slot.batchBFaculty ? ['Batch B', slot.batchBFaculty.name] : null,
              slot.room ? ['Room', slot.room] : null,
            ]}
            actions={[
              { label: 'Edit', onPress: () => handleOpenEdit(slot), testID: `edit-slot-${slot.id}` },
              { label: 'Delete', danger: true, onPress: () => handleDeleteSlot(slot), testID: `delete-slot-${slot.id}` },
            ]}
          />
        ))
      )}

      <Sheet
        visible={showForm}
        onClose={() => setShowForm(false)}
        title={editingSlotId ? 'Edit Timetable Slot' : 'Add Timetable Slot'}
        testID="slot-form"
        footer={
          <>
            <Button variant="secondary" title="Cancel" onPress={() => setShowForm(false)} disabled={submitting} />
            <Button title={submitting ? 'Saving…' : editingSlotId ? 'Update Slot' : 'Add Slot'} onPress={handleSaveSlot} disabled={submitting} testID="save-slot" />
          </>
        }
      >
        <ErrorWithClashes error={error} clashes={clashes} />
        <Select label="Weekday *" value={formData.day} onChange={(v) => setFormData({ ...formData, day: Number(v) })} disabled={submitting} options={DAYS} />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <DateTimeField style={{ flex: 1 }} label="Start Time (HH:MM) *" mode="time" value={formData.startTime} onChange={(v) => setFormData({ ...formData, startTime: v })} disabled={submitting} />
          <DateTimeField style={{ flex: 1 }} label="End Time (HH:MM) *" mode="time" value={formData.endTime} onChange={(v) => setFormData({ ...formData, endTime: v })} disabled={submitting} />
        </View>
        <Select
          label="Subject"
          value={formData.subjectId}
          onChange={(v) => setFormData({ ...formData, subjectId: v })}
          disabled={submitting}
          emptyOption="-- No Subject / Free --"
          options={subjects.map((s) => ({ value: s.id, label: s.code ? `${s.code} — ${s.name}` : s.name }))}
          testID="slot-subject"
        />
        <Select label="Faculty (Batch A / Theory)" value={formData.facultyId} onChange={(v) => setFormData({ ...formData, facultyId: v })} disabled={submitting} emptyOption="-- No Faculty / TBA --" options={facultyOpts} testID="slot-faculty" />
        <Select label="Batch B Faculty (Labs)" value={formData.batchBFacultyId} onChange={(v) => setFormData({ ...formData, batchBFacultyId: v })} disabled={submitting} emptyOption="-- No Batch B Faculty --" options={facultyOpts} />
        <TextField label="Room / Location" placeholder="e.g. 1302 or Lab 3" value={formData.room} onChangeText={(v) => setFormData({ ...formData, room: v })} maxLength={50} editable={!submitting} />
      </Sheet>
      {confirmDialog}
    </View>
  );
}
