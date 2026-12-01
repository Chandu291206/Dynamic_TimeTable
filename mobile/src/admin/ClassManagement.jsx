/** Port of admin/ClassManagement.jsx (+ Excel / JSON timetable upload modals, clear timetable). */
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { clearClassTimetable, createClass, deleteClass, getAdminClasses, updateClass } from '../api/admin';
import { AdminCard, EmptyCard, RowCard, SectionHeader } from '../components/Console';
import Select from '../components/Select';
import { Alert, Badge, Button, ScheduleState, TextButton, TextField } from '../components/ui';
import useConfirm from '../hooks/useConfirm';
import useFetchEffect from '../hooks/useFetchEffect';
import UploadExcelModal from './UploadExcelModal';
import UploadTimetableModal from './UploadTimetableModal';

const EMPTY = { year: 3, branch: '', section: '' };

export default function ClassManagement() {
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingClass, setEditingClass] = useState(null);
  const [formData, setFormData] = useState(EMPTY);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showUploadExcelModal, setShowUploadExcelModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirm, confirmDialog] = useConfirm();

  const filteredClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter((cls) => [cls.label, cls.branch, cls.section, `year ${cls.year}`, `sec ${cls.section}`].filter(Boolean).join(' ').toLowerCase().includes(q));
  }, [classes, searchQuery]);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getAdminClasses();
      setClasses(res.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load classes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFetchEffect(loadClasses, [loadClasses]);

  const handleOpenAdd = () => {
    setEditingClass(null);
    setFormData(EMPTY);
    setError('');
    setSuccess('');
  };

  const handleStartEdit = (classRoom) => {
    setEditingClass(classRoom);
    setFormData({ year: classRoom.year, branch: classRoom.branch, section: classRoom.section });
    setError('');
    setSuccess('');
  };

  const handleSubmit = async () => {
    if (!formData.branch.trim() || !formData.section.trim()) {
      setError('Year, branch, and section are all required.');
      return;
    }
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      const payload = { year: Number(formData.year), branch: formData.branch.trim().toUpperCase(), section: formData.section.trim().toUpperCase() };
      if (editingClass) {
        await updateClass(editingClass.id, payload);
        setSuccess(`Class '${editingClass.label}' updated successfully.`);
        setEditingClass(null);
      } else {
        await createClass(payload);
        setSuccess(`Class 'Y${payload.year} - ${payload.branch} - ${payload.section}' created.`);
        setFormData(EMPTY);
      }
      await loadClasses();
    } catch (err) {
      setError(err.message || 'Could not save class.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClearTimetable = async (classRoom) => {
    const ok = await confirm({
      title: 'Clear Timetable?',
      message: `Are you sure you want to clear the timetable for '${classRoom.label}'? All timetable slots and schedule entries for this class will be removed, but the class room itself will remain.`,
      confirmText: 'Clear Timetable',
      danger: true,
    });
    if (!ok) return;
    setError('');
    setSuccess('');
    try {
      const res = await clearClassTimetable(classRoom.id);
      setSuccess(res?.message || `Timetable for '${classRoom.label}' cleared successfully.`);
      await loadClasses();
    } catch (err) {
      setError(err.message || 'Could not clear timetable.');
    }
  };

  const handleDeleteClass = async (classRoom) => {
    const ok = await confirm({
      title: 'Delete Class?',
      message: `Are you sure you want to delete '${classRoom.label}'? The class room and all its associated timetable slots will be permanently removed.`,
      confirmText: 'Delete Class',
      danger: true,
    });
    if (!ok) return;
    setError('');
    setSuccess('');
    try {
      await deleteClass(classRoom.id);
      setSuccess(`Class '${classRoom.label}' deleted.`);
      await loadClasses();
    } catch (err) {
      setError(err.message || 'Could not delete class.');
    }
  };

  return (
    <View testID="class-management">
      <SectionHeader title="Class Management" subtitle="Create, view, and configure academic batches and sections in the institution.">
        <Button
          variant="secondary"
          title="📊 Upload Timetable Excel (.xlsx)"
          testID="open-excel-upload"
          onPress={() => {
            setError('');
            setSuccess('');
            setShowUploadExcelModal(true);
          }}
        />
        <Button
          title="📁 Upload Timetable JSON"
          testID="open-json-upload"
          onPress={() => {
            setError('');
            setSuccess('');
            setShowUploadModal(true);
          }}
        />
      </SectionHeader>

      {error ? <Alert type="error">{error}</Alert> : null}
      {success ? <Alert type="success">{success}</Alert> : null}

      <AdminCard title={editingClass ? `Edit ${editingClass.label}` : 'Create New Class'} right={editingClass ? <TextButton title="Cancel" onPress={handleOpenAdd} /> : null}>
        <Select
          label="Year of Study (1 – 4) *"
          value={formData.year}
          onChange={(v) => setFormData({ ...formData, year: Number(v) })}
          disabled={submitting}
          options={[1, 2, 3, 4].map((y) => ({ value: y, label: `Year ${y}` }))}
        />
        <TextField label="Branch / Department *" placeholder="e.g. AIML, CSE, ECE, IT" value={formData.branch} onChangeText={(v) => setFormData({ ...formData, branch: v })} editable={!submitting} autoCapitalize="characters" testID="class-branch" />
        <TextField label="Section *" placeholder="e.g. A, B, C" value={formData.section} onChangeText={(v) => setFormData({ ...formData, section: v })} editable={!submitting} autoCapitalize="characters" testID="class-section" />
        <Button title={submitting ? 'Saving…' : editingClass ? 'Update Class' : 'Create Class'} onPress={handleSubmit} disabled={submitting} testID="save-class" />
      </AdminCard>

      <AdminCard title="Institutional Classes" right={<Badge>{searchQuery.trim() ? `${filteredClasses.length} / ${classes.length}` : `${classes.length} active`}</Badge>}>
        {!loading && classes.length > 0 ? (
          <TextField value={searchQuery} onChangeText={setSearchQuery} placeholder="Search by class label, year, branch, or section…" autoCapitalize="none" />
        ) : null}
        {loading ? (
          <ScheduleState variant="loading" message="Loading classes…" />
        ) : classes.length === 0 ? (
          <EmptyCard message="No classes registered yet. Create your first academic class." />
        ) : filteredClasses.length === 0 ? (
          <EmptyCard message={`No classes match "${searchQuery}".`} />
        ) : (
          filteredClasses.map((cls) => (
            <RowCard
              key={cls.id}
              testID={`class-row-${cls.id}`}
              title={cls.label}
              lines={[
                ['Year', `Year ${cls.year}`],
                ['Branch', cls.branch],
                ['Section', `Sec ${cls.section}`],
              ]}
              actions={[
                { label: 'Timetable ↗', onPress: () => router.push(`/timetable/${cls.id}`) },
                { label: 'Clear Timetable', onPress: () => handleClearTimetable(cls), testID: `clear-tt-${cls.id}` },
                { label: 'Edit', onPress: () => handleStartEdit(cls) },
                { label: 'Delete Class', danger: true, onPress: () => handleDeleteClass(cls), testID: `delete-class-${cls.id}` },
              ]}
            />
          ))
        )}
      </AdminCard>

      <UploadTimetableModal
        isOpen={showUploadModal}
        onClose={() => setShowUploadModal(false)}
        onSuccess={(msg) => {
          setSuccess(msg);
          loadClasses();
        }}
      />
      <UploadExcelModal
        isOpen={showUploadExcelModal}
        onClose={() => setShowUploadExcelModal(false)}
        onSuccess={(msg) => {
          setSuccess(msg);
          loadClasses();
        }}
      />
      {confirmDialog}
    </View>
  );
}
