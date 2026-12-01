/** Port of admin/FacultyManagement.jsx. Table rows → cards; add/edit form → bottom sheet. */
import { useCallback, useMemo, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { createFaculty, deleteFaculty, getAdminFaculty, getAdminFacultySyncStatus, scrapeFacultyWeb, triggerFacultySync, updateFaculty } from '../api/admin';
import { LONG_REQUEST_MS } from '../api/client';
import { EmptyCard, RowCard, SectionHeader } from '../components/Console';
import FacultyAvatar from '../components/FacultyAvatar';
import Select from '../components/Select';
import Sheet from '../components/Sheet';
import { Alert, Badge, Button, ScheduleState, TextButton, TextField } from '../components/ui';
import useConfirm from '../hooks/useConfirm';
import useFetchEffect from '../hooks/useFetchEffect';
import { colors, fonts, weights } from '../theme';
import { listStoredBrowserPdfs, processPdfQueue } from '../utils/facultyPdfStorage';
import { formatDateTime } from '../utils/format';
import { formatUploadError } from '../utils/timetableImport';

const EMPTY_FORM = { name: '', department: '', designation: '', qualification: '', staffId: '', email: '' };

export default function FacultyManagement() {
  const [facultyList, setFacultyList] = useState([]);
  const [syncStatus, setSyncStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [scrapingWeb, setScrapingWeb] = useState(false);
  const [scrapingId, setScrapingId] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [storedPdfIds, setStoredPdfIds] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [profileFilter, setProfileFilter] = useState('ALL');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [confirm, confirmDialog] = useConfirm();

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [facRes, syncRes, storedPdfs] = await Promise.all([
        getAdminFaculty(),
        getAdminFacultySyncStatus().catch(() => null),
        listStoredBrowserPdfs().catch(() => []),
      ]);
      setFacultyList(facRes.data || []);
      setSyncStatus(syncRes?.data || null);
      setStoredPdfIds(storedPdfs.map((p) => p.facultyId));
    } catch (err) {
      setError(err.message || 'Failed to load faculty records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFetchEffect(loadData, [loadData]);

  const departmentOptions = useMemo(() => {
    const set = new Set();
    for (const f of facultyList) if (f.department && f.department.trim()) set.add(f.department.trim());
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [facultyList]);

  const filteredFaculty = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return facultyList.filter((f) => {
      if (departmentFilter !== 'ALL' && (f.department || '').trim() !== departmentFilter) return false;
      if (profileFilter === 'HAS_PHOTO' && !f.imageSourceUrl && !f.imageUrl) return false;
      if (profileFilter === 'NO_PHOTO' && (f.imageSourceUrl || f.imageUrl)) return false;
      if (profileFilter === 'HAS_PROFILE' && !f.profileSourceUrl) return false;
      if (profileFilter === 'NO_PROFILE' && f.profileSourceUrl) return false;
      if (q) {
        const haystack = [f.name, f.staffId, f.email, f.department, f.designation, f.qualification].filter(Boolean).join(' ').toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [facultyList, searchQuery, departmentFilter, profileFilter]);

  const hasActiveFilters = searchQuery.trim() !== '' || departmentFilter !== 'ALL' || profileFilter !== 'ALL';

  const handleSync = async () => {
    setSyncing(true);
    setError('');
    setSuccess('');
    try {
      const res = await triggerFacultySync({ timeoutMs: LONG_REQUEST_MS });
      setSuccess(`Faculty synchronization completed: ${res.data?.created ?? 0} created, ${res.data?.updated ?? 0} updated, ${res.data?.unchanged ?? 0} unchanged.`);
      await loadData();
    } catch (err) {
      setError(err.message || 'Faculty synchronization failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleScrapeWeb = async (id = null) => {
    if (id) setScrapingId(id);
    else setScrapingWeb(true);
    setError('');
    setSuccess('');
    try {
      const res = await scrapeFacultyWeb(id, { timeoutMs: LONG_REQUEST_MS });
      const matched = res.data?.matchedCount ?? 0;
      const updated = res.data?.updatedCount ?? 0;
      const assigned = res.data?.imageUrlsAssigned ?? 0;
      const pdfQueue = res.data?.pdfQueue ?? [];
      if (pdfQueue.length > 0) {
        setSuccess(`HTML scraping complete (matched ${matched}, updated ${updated}). Now continuing with ${pdfQueue.length} queued PDF profile(s) into local device storage...`);
        const pdfResult = await processPdfQueue(pdfQueue, (p) => {
          setSuccess(`Processing queued PDF profiles in device storage (${p.current}/${p.total}): ${p.item.name}...`);
        });
        setSuccess(
          `Web scraping finished: matched ${matched} faculty, updated ${updated} records, assigned ${assigned} image URLs. Processed ${pdfResult.total} queued PDF profile(s) (synchronized ${pdfResult.valuesSent} extracted values and cleaned up temporary local device storage).`
        );
      } else {
        setSuccess(`Web profile scraping finished: matched ${matched} faculty, updated ${updated} records, assigned ${assigned} image URLs.`);
      }
      await loadData();
    } catch (err) {
      setError(err.message || 'Web scraping failed.');
    } finally {
      setScrapingWeb(false);
      setScrapingId(null);
    }
  };

  const handleOpenAdd = () => {
    setError('');
    setEditingId(null);
    setFormData(EMPTY_FORM);
    setShowForm(true);
  };

  const handleOpenEdit = (faculty) => {
    setError('');
    setEditingId(faculty.id);
    setFormData({
      name: faculty.name || '',
      department: faculty.department || '',
      designation: faculty.designation || '',
      qualification: faculty.qualification || '',
      staffId: faculty.staffId || '',
      email: faculty.email || '',
    });
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!formData.name.trim()) {
      setError('Faculty name is required.');
      return;
    }
    if (!formData.staffId.trim()) {
      setError('Staff ID is required.');
      return;
    }
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      // Blank optional fields are sent as null: the backend rejects email "" (NOTES.md B8).
      const payload = Object.fromEntries(Object.entries(formData).map(([k, v]) => [k, k === 'name' || k === 'staffId' ? v : v.trim() ? v : null]));
      if (editingId) {
        await updateFaculty(editingId, payload);
        setSuccess(`Faculty '${formData.name}' updated successfully.`);
      } else {
        await createFaculty(payload);
        setSuccess(`Faculty '${formData.name}' added successfully.`);
      }
      setShowForm(false);
      await loadData();
    } catch (err) {
      setError(formatUploadError(err, 'Could not save faculty record.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id, name) => {
    if (!(await confirm({ message: `Are you sure you want to delete '${name}'? This cannot be undone.`, danger: true, confirmText: 'Delete' }))) return;
    setError('');
    setSuccess('');
    try {
      await deleteFaculty(id);
      setSuccess(`Faculty '${name}' removed.`);
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not delete faculty member. They may be referenced in scheduled slots.');
    }
  };

  const set = (key) => (v) => setFormData((prev) => ({ ...prev, [key]: v }));

  return (
    <View testID="faculty-management">
      <SectionHeader title="Faculty Management" subtitle="Manage institutional faculty records or synchronize live details from the official college staff database.">
        <Button variant="secondary" title={scrapingWeb ? 'Scraping Web…' : '🌐 Scrape Web Profiles & Photos'} onPress={() => handleScrapeWeb(null)} disabled={scrapingWeb || syncing} testID="scrape-all" />
        <Button variant="secondary" title={syncing ? 'Synchronizing…' : '↻ Sync From Official GRIET Website'} onPress={handleSync} disabled={syncing || scrapingWeb} testID="sync-faculty" />
        <Button title="+ Add Faculty" onPress={handleOpenAdd} testID="add-faculty" />
      </SectionHeader>

      {syncStatus ? (
        <View style={{ padding: 12, marginBottom: 14, borderWidth: 1, borderColor: '#e7cdb1', backgroundColor: '#fcf1e4', gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: syncStatus.status === 'SUCCESS' || syncStatus.status === 'COMPLETED' ? colors.statusReady : syncStatus.status === 'FAILED' ? colors.danger : colors.statusChecking }} />
            <Text style={{ color: colors.saffronDark, fontWeight: weights.heavy, fontSize: 13 }}>
              Last Sync: {syncStatus.status}
              {syncStatus.finishedAt ? ` · ${formatDateTime(syncStatus.finishedAt)}` : ''}
            </Text>
          </View>
          <Text style={{ color: colors.saffronDark, fontSize: 12.5 }} testID="sync-counts">
            Created: {syncStatus.created ?? 0} | Updated: {syncStatus.updated ?? 0} | Unchanged: {syncStatus.unchanged ?? 0} | Skipped: {syncStatus.skipped ?? 0} | Failed: {syncStatus.failed ?? 0}
          </Text>
        </View>
      ) : null}
      {syncStatus?.issues?.length > 0 ? (
        <Alert type="warning">
          <Text style={{ color: colors.warningText, fontWeight: weights.bold, fontSize: 13.5 }}>
            ⚠ Sync Review Notice: {syncStatus.issues.length} item(s) skipped or flagged during last sync:
          </Text>
          {syncStatus.issues.slice(0, 5).map((issue, idx) => (
            <Text key={idx} style={{ color: colors.warningText, fontSize: 13, marginTop: 4 }}>
              • {issue.type}: {issue.name || issue.staffId || 'Unknown'} — {issue.reason || issue.error || 'Review needed'}
            </Text>
          ))}
          {syncStatus.issues.length > 5 ? <Text style={{ color: colors.warningText, fontSize: 13, marginTop: 4 }}>...and {syncStatus.issues.length - 5} more issues.</Text> : null}
        </Alert>
      ) : null}

      {error ? <Alert type="error">{error}</Alert> : null}
      {success ? <Alert type="success">{success}</Alert> : null}

      {!loading && facultyList.length > 0 ? (
        <View style={{ marginBottom: 6 }}>
          <TextField value={searchQuery} onChangeText={setSearchQuery} placeholder="Search by name, staff ID, email, or designation…" accessibilityLabel="Search faculty" autoCapitalize="none" testID="faculty-search" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Select style={{ flex: 1 }} value={departmentFilter} onChange={setDepartmentFilter} options={[{ value: 'ALL', label: 'All Departments' }, ...departmentOptions.map((d) => ({ value: d, label: d }))]} />
            <Select
              style={{ flex: 1 }}
              value={profileFilter}
              onChange={setProfileFilter}
              options={[
                { value: 'ALL', label: 'All Profiles' },
                { value: 'HAS_PHOTO', label: 'With Photo' },
                { value: 'NO_PHOTO', label: 'Missing Photo' },
                { value: 'HAS_PROFILE', label: 'With Web Profile' },
                { value: 'NO_PROFILE', label: 'Missing Web Profile' },
              ]}
            />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14 }}>
            <Badge>{`${filteredFaculty.length} / ${facultyList.length}`}</Badge>
            {hasActiveFilters ? (
              <TextButton
                title="Clear"
                onPress={() => {
                  setSearchQuery('');
                  setDepartmentFilter('ALL');
                  setProfileFilter('ALL');
                }}
              />
            ) : null}
          </View>
        </View>
      ) : null}

      {loading ? (
        <ScheduleState variant="loading" message="Loading faculty records…" />
      ) : facultyList.length === 0 ? (
        <EmptyCard title="No faculty records" message='You can add faculty records manually or tap "Sync From Official GRIET Website" to import them automatically.' />
      ) : filteredFaculty.length === 0 ? (
        <EmptyCard title="No matching faculty found" message="Try adjusting your search query or clearing the active filters." />
      ) : (
        filteredFaculty.map((faculty) => {
          const isPdf = faculty.profileSourceUrl?.toLowerCase().endsWith('.pdf');
          return (
            <RowCard
              key={faculty.id}
              testID={`faculty-row-${faculty.id}`}
              leading={<FacultyAvatar faculty={faculty} size="medium" />}
              title={
                <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 17, fontWeight: weights.bold }}>{faculty.name}</Text>
              }
              lines={[
                ['Staff ID', faculty.staffId || '—'],
                ['Department', faculty.department || '—'],
                ['Designation', faculty.designation || '—'],
              ]}
              actions={[
                { label: scrapingId === faculty.id ? 'Scraping…' : '🌐 Scrape', onPress: () => handleScrapeWeb(faculty.id), disabled: scrapingId === faculty.id || scrapingWeb },
                { label: 'Edit', onPress: () => handleOpenEdit(faculty), testID: `edit-faculty-${faculty.id}` },
                { label: 'Delete', danger: true, onPress: () => handleDelete(faculty.id, faculty.name), testID: `delete-faculty-${faculty.id}` },
              ]}
            >
              {faculty.email ? (
                <Text style={{ fontSize: 13.4, color: colors.ink }}>
                  <Text style={{ color: colors.dtLabel, fontWeight: weights.bold }}>Email: </Text>
                  <Text style={{ color: colors.saffronDark, textDecorationLine: 'underline' }} onPress={() => Linking.openURL(`mailto:${faculty.email}`)}>
                    {faculty.email}
                  </Text>
                </Text>
              ) : null}
              {faculty.profileSourceUrl ? (
                <Text style={{ marginTop: 2, color: colors.saffronDark, fontWeight: weights.bold, fontSize: 13 }} onPress={() => Linking.openURL(faculty.profileSourceUrl)}>
                  {isPdf ? `📄 PDF Profile ${storedPdfIds.includes(faculty.id) ? '✓ (Device Stored)' : '↗'}` : '🔗 Official Profile ↗'}
                </Text>
              ) : null}
            </RowCard>
          );
        })
      )}

      <Sheet
        visible={showForm}
        onClose={() => setShowForm(false)}
        title={editingId ? 'Edit Faculty Member' : 'Add New Faculty Member'}
        testID="faculty-form"
        footer={
          <>
            <Button variant="secondary" title="Cancel" onPress={() => setShowForm(false)} disabled={submitting} />
            <Button title={submitting ? 'Saving…' : editingId ? 'Update Faculty' : 'Create Faculty'} onPress={handleSave} disabled={submitting} testID="save-faculty" />
          </>
        }
      >
        {error ? <Alert type="error">{error}</Alert> : null}
        <TextField label="Full Name *" value={formData.name} onChangeText={set('name')} editable={!submitting} testID="fac-name" />
        <TextField label="Department" placeholder="e.g. CSE-AIML" value={formData.department} onChangeText={set('department')} editable={!submitting} />
        <TextField label="Designation" placeholder="e.g. Assistant Professor" value={formData.designation} onChangeText={set('designation')} editable={!submitting} />
        <TextField label="Qualification" placeholder="e.g. M.Tech, Ph.D" value={formData.qualification} onChangeText={set('qualification')} editable={!submitting} />
        <TextField label="Staff ID *" placeholder="e.g. 1542" value={formData.staffId} onChangeText={set('staffId')} editable={!submitting} autoCapitalize="none" testID="fac-staffid" />
        <TextField label="Email" placeholder="name@griet.ac.in" value={formData.email} onChangeText={set('email')} editable={!submitting} keyboardType="email-address" autoCapitalize="none" />
      </Sheet>
      {confirmDialog}
    </View>
  );
}
