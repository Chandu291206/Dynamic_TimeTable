/** Port of admin/SubjectManagement.jsx (add/edit card above the subject list on phones). */
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { createSubject, deleteSubject, getAdminSubjects, updateSubject } from '../api/admin';
import { AdminCard, EmptyCard, RowCard, SectionHeader } from '../components/Console';
import { Alert, Badge, Button, ScheduleState, TextButton, TextField } from '../components/ui';
import useConfirm from '../hooks/useConfirm';
import useFetchEffect from '../hooks/useFetchEffect';

export default function SubjectManagement() {
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [editingSubject, setEditingSubject] = useState(null);
  const [editName, setEditName] = useState('');
  const [editCode, setEditCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirm, confirmDialog] = useConfirm();

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return subjects;
    return subjects.filter((sub) => [sub.code, sub.name, `#${sub.id}`].filter(Boolean).join(' ').toLowerCase().includes(q));
  }, [subjects, searchQuery]);

  const loadSubjects = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getAdminSubjects();
      setSubjects(res.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load subjects.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFetchEffect(loadSubjects, [loadSubjects]);

  const handleAddSubject = async () => {
    if (!name.trim()) return;
    const cleanCode = (code || name).trim().toUpperCase();
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      await createSubject({ name: name.trim(), code: cleanCode });
      setSuccess(`Subject '${name.trim()}' (${cleanCode}) added successfully.`);
      setName('');
      setCode('');
      await loadSubjects();
    } catch (err) {
      setError(err.message || 'Could not add subject.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartEdit = (subject) => {
    setEditingSubject(subject);
    setEditName(subject.name);
    setEditCode(subject.code || '');
    setError('');
    setSuccess('');
  };

  const handleUpdateSubject = async () => {
    if (!editName.trim() || !editingSubject) return;
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      await updateSubject(editingSubject.id, { name: editName.trim(), code: editCode.trim().toUpperCase() || undefined });
      setSuccess(`Subject updated to '${editName.trim()}'.`);
      setEditingSubject(null);
      await loadSubjects();
    } catch (err) {
      setError(err.message || 'Could not update subject.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSubject = async (subject) => {
    if (!(await confirm({ message: `Are you sure you want to delete subject '${subject.name}'?`, danger: true, confirmText: 'Delete' }))) return;
    setError('');
    setSuccess('');
    try {
      await deleteSubject(subject.id);
      setSuccess(`Subject '${subject.name}' deleted.`);
      await loadSubjects();
    } catch (err) {
      setError(err.message || 'Could not delete subject. It is referenced by timetable slots.');
    }
  };

  return (
    <View testID="subject-management">
      <SectionHeader title="Subject Management" subtitle="Configure academic courses and subjects available for scheduling and timetable overrides." />
      {error ? <Alert type="error">{error}</Alert> : null}
      {success ? <Alert type="success">{success}</Alert> : null}

      {editingSubject ? (
        <AdminCard title="Edit Subject" right={<TextButton title="Cancel" onPress={() => setEditingSubject(null)} />}>
          <TextField label="Subject Code *" value={editCode} onChangeText={setEditCode} editable={!submitting} autoCapitalize="characters" />
          <TextField label="Subject Name *" value={editName} onChangeText={setEditName} editable={!submitting} />
          <Button title={submitting ? 'Updating…' : 'Update Subject'} onPress={handleUpdateSubject} disabled={submitting} />
        </AdminCard>
      ) : (
        <AdminCard title="Add New Subject">
          <TextField label="Subject Code *" placeholder="e.g. CS301, CN, FLAT" value={code} onChangeText={setCode} editable={!submitting} autoCapitalize="characters" testID="subject-code" />
          <TextField label="Subject Name *" placeholder="e.g. Computer Networks" value={name} onChangeText={setName} editable={!submitting} testID="subject-name" />
          <Button title={submitting ? 'Adding…' : '+ Add Subject'} onPress={handleAddSubject} disabled={submitting} testID="add-subject" />
        </AdminCard>
      )}

      <AdminCard title="Existing Subjects" right={<Badge>{searchQuery.trim() ? `${filteredSubjects.length} / ${subjects.length}` : `${subjects.length} total`}</Badge>}>
        {!loading && subjects.length > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <TextField style={{ flex: 1 }} value={searchQuery} onChangeText={setSearchQuery} placeholder="Search by subject code, name, or ID…" autoCapitalize="none" />
            {searchQuery.trim() ? <TextButton title="Clear" onPress={() => setSearchQuery('')} style={{ marginBottom: 16 }} /> : null}
          </View>
        ) : null}
        {loading ? (
          <ScheduleState variant="loading" message="Loading subjects…" />
        ) : subjects.length === 0 ? (
          <EmptyCard message="No subjects added yet. Create your first subject using the form." />
        ) : filteredSubjects.length === 0 ? (
          <EmptyCard message={`No subjects match "${searchQuery}".`} />
        ) : (
          filteredSubjects.map((sub) => (
            <RowCard
              key={sub.id}
              testID={`subject-row-${sub.id}`}
              title={sub.name}
              lines={[
                ['ID', `#${sub.id}`],
                ['Code', sub.code || '—'],
              ]}
              actions={[
                { label: 'Edit', onPress: () => handleStartEdit(sub) },
                { label: 'Delete', danger: true, onPress: () => handleDeleteSubject(sub), testID: `delete-subject-${sub.id}` },
              ]}
            >
              {sub.isBreak ? <Badge kind="primary">Break</Badge> : null}
            </RowCard>
          ))
        )}
      </AdminCard>
      {confirmDialog}
    </View>
  );
}
