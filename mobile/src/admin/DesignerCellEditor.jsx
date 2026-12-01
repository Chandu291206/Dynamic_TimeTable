/**
 * Port of admin/DesignerCellEditor.jsx as a bottom sheet. Same span options (1–3 periods, "[Lab]"),
 * Batch B picker for multi-period slots, busy faculty disabled with "[BUSY: <class>]",
 * "[Already Batch A]", break subjects clear faculty, server clash list on save failure.
 */
import { useMemo, useState } from 'react';
import { Text } from 'react-native';
import Select from '../components/Select';
import Sheet from '../components/Sheet';
import { Alert, Button, TextField } from '../components/ui';
import useConfirm from '../hooks/useConfirm';
import { colors, weights } from '../theme';
import { buildSpanOptions, facultyConflict } from '../utils/designer';
import { DAY_NAMES } from '../utils/timetable';

export default function DesignerCellEditor({ cell, periods = [], subjects = [], faculty = [], busyMap = {}, expectedVersion, onSave, onClear, onClose }) {
  const { day, startTime, slot } = cell;
  const [subjectId, setSubjectId] = useState(slot?.subjectId ? String(slot.subjectId) : '');
  const [facultyId, setFacultyId] = useState(slot?.facultyId ? String(slot.facultyId) : '');
  const [batchBFacultyId, setBatchBFacultyId] = useState(slot?.batchBFacultyId ? String(slot.batchBFacultyId) : '');
  const [room, setRoom] = useState(slot?.room || '');
  const spanOptions = useMemo(() => buildSpanOptions(periods, startTime, cell.endTime), [periods, startTime, cell.endTime]);
  const [spanCount, setSpanCount] = useState(() => spanOptions.find((o) => o.endTime === slot?.endTime)?.count || 1);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [clashes, setClashes] = useState([]);
  const [confirm, confirmDialog] = useConfirm();

  const currentSpan = spanOptions.find((o) => o.count === spanCount) || spanOptions[0];
  const effectiveEndTime = currentSpan ? currentSpan.endTime : cell.endTime || '09:50';
  const selectedSubject = subjectId ? subjects.find((s) => s.id === Number(subjectId)) || null : null;
  const isBreak = Boolean(selectedSubject?.isBreak || selectedSubject?.code === 'LUNCH');

  const range = { day, startTime, endTime: effectiveEndTime };

  const batchAOptions = faculty.map((f) => {
    const conflict = facultyConflict(busyMap, f.id, range);
    const isBusy = conflict && slot?.facultyId !== f.id;
    return {
      value: f.id,
      label: `${f.name} — Staff ID: ${f.staffId || '—'} ${f.department ? `(${f.department})` : ''}`.trim(),
      disabled: Boolean(isBusy),
      reason: isBusy ? `[BUSY: ${conflict.classLabel}]` : undefined,
    };
  });

  const batchBOptions = faculty.map((f) => {
    const conflict = facultyConflict(busyMap, f.id, range);
    const isBusy = conflict && slot?.batchBFacultyId !== f.id;
    const isSameAsBatchA = facultyId && Number(facultyId) === f.id;
    return {
      value: f.id,
      label: `${f.name} — Staff ID: ${f.staffId || '—'}`,
      disabled: Boolean(isBusy || isSameAsBatchA),
      reason: isSameAsBatchA ? '[Already Batch A]' : isBusy ? `[BUSY: ${conflict.classLabel}]` : undefined,
    };
  });

  const handleSubmit = async () => {
    if (!subjectId) {
      setErrorMsg('Please choose a subject.');
      return;
    }
    setErrorMsg(null);
    setClashes([]);
    setSaving(true);
    try {
      await onSave({
        day,
        startTime,
        endTime: effectiveEndTime,
        room: room.trim() || null,
        subjectId: subjectId ? Number(subjectId) : null,
        facultyId: isBreak ? null : facultyId ? Number(facultyId) : null,
        batchBFacultyId: isBreak || spanCount <= 1 ? null : batchBFacultyId ? Number(batchBFacultyId) : null,
        expectedVersion,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save cell');
      if (Array.isArray(err.clashes)) setClashes(err.clashes);
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    if (!(await confirm({ message: 'Clear this timetable slot?', danger: true, confirmText: 'Clear Slot' }))) return;
    setErrorMsg(null);
    setSaving(true);
    try {
      await onClear({ day, startTime, expectedVersion });
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to clear cell');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      accent={colors.indigo}
      eyebrow={`${DAY_NAMES[day]} · ${startTime} – ${effectiveEndTime}`}
      title={slot ? 'Edit Timetable Slot' : 'Assign Timetable Slot'}
      testID="cell-editor"
      footer={
        <>
          {slot ? <Button variant="dangerOutline" title="Clear Slot" onPress={handleClear} disabled={saving} testID="cell-clear" /> : null}
          <Button variant="secondary" title="Cancel" onPress={onClose} disabled={saving} />
          <Button variant="admin" title={saving ? 'Saving...' : 'Apply & Save'} onPress={handleSubmit} disabled={saving} testID="cell-save" />
        </>
      }
    >
      {errorMsg ? (
        <Alert type="error" testID="cell-error">
          <Text style={{ color: colors.danger, fontWeight: weights.bold, fontSize: 14 }}>Save Blocked: {errorMsg}</Text>
          {clashes.map((c, i) => (
            <Text key={i} style={{ color: colors.danger, fontSize: 13, marginTop: 4 }}>
              • {c.message}
            </Text>
          ))}
        </Alert>
      ) : null}

      <Select
        testID="cell-subject"
        label="Subject / Course *"
        value={subjectId}
        onChange={(v) => {
          setSubjectId(v);
          const s = subjects.find((x) => x.id === Number(v));
          if (s?.isBreak || s?.code === 'LUNCH') {
            setFacultyId('');
            setBatchBFacultyId('');
          }
        }}
        placeholder="— Choose Subject —"
        options={subjects.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}${s.isBreak ? ' (Break)' : ''}` }))}
      />

      {spanOptions.length > 1 ? (
        <Select testID="cell-span" label="Slot Duration / Period Span" value={spanCount} onChange={(v) => setSpanCount(Number(v))} options={spanOptions.map((o) => ({ value: o.count, label: o.label }))} />
      ) : null}

      {!isBreak ? (
        <>
          <Select testID="cell-faculty" label="Faculty (Primary / Batch A)" value={facultyId} onChange={setFacultyId} emptyOption="— Unassigned (T&P / Self Study) —" options={batchAOptions} searchable />
          {spanCount > 1 ? (
            <Select testID="cell-batchb" label="Batch B Faculty (For Lab Sessions)" value={batchBFacultyId} onChange={setBatchBFacultyId} emptyOption="— No Batch B Faculty —" options={batchBOptions} searchable />
          ) : null}
        </>
      ) : (
        <Text style={{ color: colors.muted, fontStyle: 'italic', marginBottom: 16 }}>Break subjects do not have faculty assigned.</Text>
      )}

      <TextField label="Room / Location (Optional)" placeholder="e.g. 1302 or Lab 3" value={room} onChangeText={setRoom} maxLength={50} />
      {confirmDialog}
    </Sheet>
  );
}
