/** Port of admin/CRManagement.jsx ("Manage Accounts": Faculty / HOD / CR). */
import { useCallback, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { assignCRClass, createAccount, deleteAccount, getAdminAccounts, getAdminClasses, getAdminFaculty, updateAccount } from '../api/admin';
import { EmptyCard, RowCard, SectionHeader } from '../components/Console';
import Select from '../components/Select';
import Sheet from '../components/Sheet';
import { Alert, Badge, Button, ScheduleState, TextField } from '../components/ui';
import useConfirm from '../hooks/useConfirm';
import useFetchEffect from '../hooks/useFetchEffect';
import { colors } from '../theme';

const ROLE_LABELS = { FACULTY: 'Faculty', HOD: 'HOD', CR: 'CR' };

export default function AccountsManagement() {
  const [accounts, setAccounts] = useState([]);
  const [classes, setClasses] = useState([]);
  const [facultyList, setFacultyList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [addRole, setAddRole] = useState('FACULTY');
  const [addUsername, setAddUsername] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [addClassId, setAddClassId] = useState('');
  const [addFacultyId, setAddFacultyId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reassignTarget, setReassignTarget] = useState(null);
  const [newClassId, setNewClassId] = useState('');
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [modalError, setModalError] = useState('');
  const [confirm, confirmDialog] = useConfirm();

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [accRes, classesRes, facRes] = await Promise.all([getAdminAccounts(), getAdminClasses(), getAdminFaculty()]);
      setAccounts(accRes.data || []);
      const classList = classesRes.data || [];
      const facList = facRes.data || [];
      setClasses(classList);
      setFacultyList(facList);
      setAddClassId((prev) => prev || (classList[0] ? String(classList[0].id) : ''));
      setAddFacultyId((prev) => prev || (facList[0] ? String(facList[0].id) : ''));
    } catch (err) {
      setError(err.message || 'Failed to load account records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFetchEffect(loadData, [loadData]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (roleFilter !== 'ALL' && acc.role !== roleFilter) return false;
      if (q) {
        const haystack = [acc.username, acc.role, acc.class?.label, acc.faculty?.name, acc.faculty?.staffId].filter(Boolean).join(' ').toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [accounts, roleFilter, searchQuery]);

  const handleCreateAccount = async () => {
    setModalError('');
    if (!addUsername.trim() || !addPassword) return setModalError('User ID / Username and password are required.');
    if (addRole === 'CR' && !addClassId) return setModalError('Please select an assigned class for the CR account.');
    if (addRole === 'FACULTY' && !addFacultyId) return setModalError('Please select a faculty profile to link to this Faculty account.');
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      await createAccount({
        username: addUsername.trim(),
        password: addPassword,
        role: addRole,
        classId: addRole === 'CR' ? Number(addClassId) : null,
        facultyId: addRole === 'FACULTY' ? Number(addFacultyId) : null,
        isActive: true,
      });
      setSuccess(`${ROLE_LABELS[addRole] || addRole} account '${addUsername.trim()}' created successfully.`);
      setAddUsername('');
      setAddPassword('');
      setShowAddForm(false);
      await loadData();
    } catch (err) {
      setModalError(err.message || 'Could not create account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (acc) => {
    setError('');
    setSuccess('');
    try {
      await updateAccount(acc.id, { isActive: !acc.isActive });
      setSuccess(`Account '${acc.username}' is now ${!acc.isActive ? 'Active' : 'Deactivated'}.`);
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not update account.');
    }
  };

  const handleReassignClass = async () => {
    if (!reassignTarget || !newClassId) return;
    setSubmitting(true);
    setModalError('');
    setSuccess('');
    try {
      await assignCRClass(reassignTarget.id, Number(newClassId));
      setSuccess(`Reassigned ${reassignTarget.username} to new class.`);
      setReassignTarget(null);
      await loadData();
    } catch (err) {
      setModalError(err.message || 'Failed to reassign class.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    if (!resetTarget || !newPassword) return;
    setSubmitting(true);
    setModalError('');
    setSuccess('');
    try {
      await updateAccount(resetTarget.id, { password: newPassword });
      setSuccess(`Password for ${resetTarget.username} has been reset.`);
      setResetTarget(null);
      setNewPassword('');
      await loadData();
    } catch (err) {
      setModalError(err.message || 'Failed to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAccount = async (acc) => {
    if (!(await confirm({ message: `Are you sure you want to remove ${ROLE_LABELS[acc.role] || acc.role} account '${acc.username}'?`, danger: true, confirmText: 'Delete' }))) return;
    setError('');
    setSuccess('');
    try {
      await deleteAccount(acc.id);
      setSuccess(`Account '${acc.username}' removed.`);
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not delete account.');
    }
  };

  const classOpts = classes.map((c) => ({ value: c.id, label: c.label }));

  return (
    <View testID="accounts-management">
      <SectionHeader title="Manage Accounts" subtitle="Create and manage login credentials for Faculty, HOD, and Class Representative (CR) roles.">
        <Button
          title="+ Create Account"
          testID="create-account"
          onPress={() => {
            setModalError('');
            setShowAddForm(true);
          }}
        />
      </SectionHeader>
      {error ? <Alert type="error">{error}</Alert> : null}
      {success ? <Alert type="success">{success}</Alert> : null}

      {!loading && accounts.length > 0 ? (
        <View>
          <TextField value={searchQuery} onChangeText={setSearchQuery} placeholder="Search by username, role, class, or faculty…" autoCapitalize="none" />
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <Select
              style={{ flex: 1 }}
              value={roleFilter}
              onChange={setRoleFilter}
              options={[
                { value: 'ALL', label: 'All Roles' },
                { value: 'FACULTY', label: 'Faculty' },
                { value: 'HOD', label: 'HOD' },
                { value: 'CR', label: 'CR' },
              ]}
            />
            <Badge style={{ marginTop: 14 }}>{`${filteredAccounts.length} / ${accounts.length}`}</Badge>
          </View>
        </View>
      ) : null}

      {loading ? (
        <ScheduleState variant="loading" message="Loading accounts…" />
      ) : accounts.length === 0 ? (
        <EmptyCard title="No accounts configured" message='Tap "+ Create Account" to assign login credentials for Faculty, HOD, or CR users.' />
      ) : (
        filteredAccounts.map((acc) => (
          <RowCard
            key={acc.id}
            testID={`account-row-${acc.username}`}
            title={acc.username}
            actions={[
              { label: acc.isActive ? 'Deactivate' : 'Activate', onPress: () => handleToggleActive(acc), testID: `toggle-account-${acc.username}` },
              acc.role === 'CR'
                ? {
                    label: 'Reassign',
                    onPress: () => {
                      setModalError('');
                      setReassignTarget(acc);
                      setNewClassId(String(acc.classId || classes[0]?.id || ''));
                    },
                  }
                : null,
              {
                label: 'Reset Pass',
                testID: `reset-pass-${acc.username}`,
                onPress: () => {
                  setModalError('');
                  setResetTarget(acc);
                  setNewPassword('');
                },
              },
              { label: 'Delete', danger: true, onPress: () => handleDeleteAccount(acc), testID: `delete-account-${acc.username}` },
            ]}
          >
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 2 }}>
              <Badge kind="role">{ROLE_LABELS[acc.role] || acc.role}</Badge>
              <Badge kind={acc.isActive ? 'activePill' : 'inactivePill'}>{acc.isActive ? 'Active' : 'Deactivated'}</Badge>
            </View>
            <Text style={{ marginTop: 6, color: colors.ink, fontSize: 13.4 }}>
              {acc.role === 'CR'
                ? acc.class
                  ? acc.class.label
                  : 'Unassigned'
                : acc.role === 'FACULTY'
                  ? acc.faculty
                    ? `${acc.faculty.name}  ${acc.faculty.staffId || ''}`
                    : 'Unlinked'
                  : 'Full Admin Access'}
            </Text>
          </RowCard>
        ))
      )}

      <Sheet
        visible={showAddForm}
        onClose={() => setShowAddForm(false)}
        title="Create User Account"
        testID="account-form"
        footer={
          <>
            <Button variant="secondary" title="Cancel" onPress={() => setShowAddForm(false)} disabled={submitting} />
            <Button title={submitting ? 'Creating…' : 'Create Account'} onPress={handleCreateAccount} disabled={submitting} testID="save-account" />
          </>
        }
      >
        {modalError ? <Alert type="error">{modalError}</Alert> : null}
        <Select
          label="Role *"
          value={addRole}
          onChange={setAddRole}
          disabled={submitting}
          options={[
            { value: 'FACULTY', label: 'Faculty (Assigned Classes & Profile)' },
            { value: 'HOD', label: 'HOD (Full Administrator Access)' },
            { value: 'CR', label: 'CR (Class Representative Overrides)' },
          ]}
          testID="account-role"
        />
        <TextField
          label="User ID / Username *"
          placeholder={addRole === 'FACULTY' ? 'e.g. fac_1542' : addRole === 'HOD' ? 'e.g. hod_cse' : 'e.g. cr_aiml_b'}
          value={addUsername}
          onChangeText={setAddUsername}
          editable={!submitting}
          autoCapitalize="none"
          testID="account-username"
        />
        <TextField label="Password *" placeholder="Minimum 6 characters" value={addPassword} onChangeText={setAddPassword} secureTextEntry editable={!submitting} testID="account-password" />
        {addRole === 'FACULTY' ? (
          <Select
            label="Link Faculty Profile *"
            value={addFacultyId}
            onChange={setAddFacultyId}
            disabled={submitting}
            options={facultyList.map((fac) => ({ value: fac.id, label: `${fac.name} (${fac.staffId || 'No ID'}) ${fac.department ? `· ${fac.department}` : ''}` }))}
          />
        ) : null}
        {addRole === 'CR' ? <Select label="Assigned Class *" value={addClassId} onChange={setAddClassId} disabled={submitting} options={classOpts} testID="account-class" /> : null}
        {addRole === 'HOD' ? (
          <Text style={{ color: '#5c554c', fontSize: 13.8, lineHeight: 20 }}>HOD accounts receive full administrative privileges across all timetable, faculty, and account controls.</Text>
        ) : null}
      </Sheet>

      <Sheet
        visible={!!reassignTarget}
        onClose={() => setReassignTarget(null)}
        title={`Reassign Class for ${reassignTarget?.username || ''}`}
        footer={
          <>
            <Button variant="secondary" title="Cancel" onPress={() => setReassignTarget(null)} />
            <Button title={submitting ? 'Updating…' : 'Save Assignment'} onPress={handleReassignClass} disabled={submitting} />
          </>
        }
      >
        {modalError ? <Alert type="error">{modalError}</Alert> : null}
        <Select label="Select New Class" value={newClassId} onChange={setNewClassId} disabled={submitting} options={classOpts} />
      </Sheet>

      <Sheet
        visible={!!resetTarget}
        onClose={() => setResetTarget(null)}
        title={`Reset Password for ${resetTarget?.username || ''}`}
        footer={
          <>
            <Button variant="secondary" title="Cancel" onPress={() => setResetTarget(null)} />
            <Button title={submitting ? 'Resetting…' : 'Update Password'} onPress={handleResetPassword} disabled={submitting} testID="save-password" />
          </>
        }
      >
        {modalError ? <Alert type="error">{modalError}</Alert> : null}
        <TextField label="New Password *" value={newPassword} onChangeText={setNewPassword} secureTextEntry placeholder="Enter new password" editable={!submitting} testID="new-password" />
      </Sheet>
      {confirmDialog}
    </View>
  );
}
