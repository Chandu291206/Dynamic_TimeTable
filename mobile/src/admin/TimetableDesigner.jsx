/**
 * Port of admin/TimetableDesigner.jsx: class picker → open draft (or start from published / blank) →
 * scrollable grid editor (merged lab spans, conflict badges) → cell editor sheet → validate / publish
 * (impact warnings dialog) / discard; faculty teaching load table.
 */
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  clearDesignerCell,
  createDesignerDraft,
  discardDesignerDraft,
  getAdminClasses,
  getAdminFaculty,
  getAdminSubjects,
  getDesignerAvailability,
  getDesignerDraft,
  getDesignerDrafts,
  publishDesignerDraft,
  updateDesignerCell,
  validateDesignerDraft,
} from '../api/admin';
import { LONG_REQUEST_MS } from '../api/client';
import FacultyAvatar from '../components/FacultyAvatar';
import MatrixGrid, { cellStyles } from '../components/MatrixGrid';
import Select from '../components/Select';
import Sheet from '../components/Sheet';
import { useToast } from '../components/Toast';
import { Alert, Badge, Button, ScheduleState } from '../components/ui';
import useConfirm from '../hooks/useConfirm';
import useFetchEffect from '../hooks/useFetchEffect';
import { colors, fonts, shadows, weights } from '../theme';
import { buildDesignerRow, computeFacultyLoad, isSlotClashing } from '../utils/designer';
import { formatTimeOfDay } from '../utils/format';
import { DAY_NAMES } from '../utils/timetable';
import DesignerCellEditor from './DesignerCellEditor';

export default function TimetableDesigner({ classId: propClassId, embedded = false }) {
  const toast = useToast();
  const [selectedClassId, setSelectedClassId] = useState(propClassId ? String(propClassId) : '');
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [currentDraft, setCurrentDraft] = useState(null);
  const [periods, setPeriods] = useState([]);
  const [busyMap, setBusyMap] = useState({});
  const [validation, setValidation] = useState({ isValid: true, clashes: [] });
  const [loading, setLoading] = useState(Boolean(propClassId));
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);
  const [editingCell, setEditingCell] = useState(null);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [publishWarnings, setPublishWarnings] = useState([]);
  const [confirm, confirmDialog] = useConfirm();

  useEffect(() => {
    let mounted = true;
    Promise.all([getAdminClasses(), getAdminSubjects(), getAdminFaculty()])
      .then(([clsRes, subjRes, facRes]) => {
        if (!mounted) return;
        setClasses(clsRes.data || []);
        setSubjects(subjRes.data || []);
        setFaculty(facRes.data || []);
      })
      .catch((err) => mounted && setError(err.message || 'Failed to load metadata'));
    return () => {
      mounted = false;
    };
  }, []);

  const applyDraftDetail = (draftDetailRes, availRes) => {
    setCurrentDraft(draftDetailRes.data.draft);
    setPeriods(draftDetailRes.data.periods || []);
    setValidation(draftDetailRes.data.validation || { isValid: true, clashes: [] });
    setBusyMap(availRes?.data?.busyMap || {});
  };

  const loadDraftForClass = useCallback(async (targetClassId) => {
    if (!targetClassId) {
      setCurrentDraft(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const draftsRes = await getDesignerDrafts();
      const openDraft = (draftsRes.data || []).find((d) => Number(d.classId) === Number(targetClassId) && d.status === 'OPEN');
      if (openDraft) {
        const [detail, avail] = await Promise.all([getDesignerDraft(openDraft.id), getDesignerAvailability(openDraft.id)]);
        applyDraftDetail(detail, avail);
      } else {
        setCurrentDraft(null);
        setValidation({ isValid: true, clashes: [] });
      }
    } catch (err) {
      setError(err.message || 'Failed to load timetable draft');
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshDraft = useCallback(
    async (draftId) => {
      if (!draftId) return;
      try {
        const [detail, avail] = await Promise.all([getDesignerDraft(draftId), getDesignerAvailability(draftId)]);
        if (detail?.data?.draft) applyDraftDetail(detail, avail);
      } catch {
        await loadDraftForClass(selectedClassId);
      }
    },
    [loadDraftForClass, selectedClassId]
  );

  useFetchEffect(() => loadDraftForClass(selectedClassId), [selectedClassId, loadDraftForClass]);

  const handleClassChange = (newId) => {
    setSelectedClassId(newId);
    if (!embedded) router.setParams({ classId: newId || undefined });
  };

  const handleCreateDraft = async (startFrom) => {
    if (!selectedClassId) return;
    setActionLoading(true);
    try {
      const res = await createDesignerDraft({ classId: Number(selectedClassId), startFrom });
      toast.showToast('Timetable draft created', 'success');
      if (res?.data?.id) await refreshDraft(res.data.id);
      else await loadDraftForClass(selectedClassId);
    } catch (err) {
      toast.showToast(err.message || 'Failed to create draft', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveCell = async (payload) => {
    if (!currentDraft) return;
    await updateDesignerCell(currentDraft.id, payload);
    toast.showToast('Slot updated', 'success');
    await refreshDraft(currentDraft.id);
  };

  const handleClearCell = async (payload) => {
    if (!currentDraft) return;
    await clearDesignerCell(currentDraft.id, payload);
    toast.showToast('Slot cleared', 'success');
    await refreshDraft(currentDraft.id);
  };

  const handleValidate = async () => {
    if (!currentDraft) return;
    setActionLoading(true);
    try {
      const res = await validateDesignerDraft(currentDraft.id);
      setValidation(res.data);
      if (res.data.isValid) toast.showToast('Draft is clean with zero clashes!', 'success');
      else toast.showToast(`Found ${res.data.totalClashes} conflict(s). Review conflict banner.`, 'warning');
    } catch (err) {
      toast.showToast(err.message || 'Validation failed', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handlePublish = async () => {
    if (!currentDraft) return;
    setActionLoading(true);
    try {
      const res = await publishDesignerDraft(currentDraft.id, { timeoutMs: LONG_REQUEST_MS });
      toast.showToast(res.message || 'Timetable published successfully!', 'success');
      setPublishWarnings(res.data?.impactWarnings || []);
      setPublishModalOpen(true);
      await loadDraftForClass(selectedClassId);
    } catch (err) {
      if (err.clashes && err.clashes.length > 0) setValidation({ isValid: false, clashes: err.clashes });
      toast.showToast(err.message || 'Publish failed due to conflicts', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDiscard = async () => {
    if (!currentDraft) return;
    if (!(await confirm({ message: 'Are you sure you want to discard this draft? Unsaved changes will be lost.', danger: true, confirmText: 'Discard' }))) return;
    setActionLoading(true);
    try {
      await discardDesignerDraft(currentDraft.id);
      toast.showToast('Draft discarded', 'info');
      await loadDraftForClass(selectedClassId);
    } catch (err) {
      toast.showToast(err.message || 'Failed to discard draft', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const facultyLoad = useMemo(() => computeFacultyLoad(currentDraft, periods), [currentDraft, periods]);
  const selectedClass = classes.find((c) => String(c.id) === String(selectedClassId));

  const columns = periods.map((p, idx) => ({
    key: String(p.id || idx),
    isLunch: p.isBreak,
    label: p.isBreak ? 'BREAK' : p.name || `P${p.periodNumber || idx + 1}`,
    time: `${p.startTime}–${p.endTime}`,
  }));

  const rows = DAY_NAMES.map((dayName, dayIdx) => {
    const daySlots = (currentDraft?.slots || []).filter((s) => s.day === dayIdx);
    return {
      key: String(dayIdx),
      dayName,
      cells: buildDesignerRow(daySlots, periods).map((c) => ({
        key: `${dayIdx}-${c.startIndex}`,
        startIndex: c.startIndex,
        span: c.span,
        render: () => {
          if (!c.slot) {
            return (
              <Pressable
                testID={`designer-cell-${dayIdx}-${c.period.startTime}`}
                accessibilityRole="button"
                accessibilityLabel={`Assign session for ${dayName} ${c.period.startTime}–${c.period.endTime}`}
                onPress={() => setEditingCell({ day: dayIdx, startTime: c.period.startTime, endTime: c.period.endTime, slot: null })}
                style={({ pressed }) => [cellStyles.empty, c.period.isBreak && { backgroundColor: '#f0e7d5' }, pressed && cellStyles.pressed]}
              >
                <Text style={styles.plus}>+</Text>
              </Pressable>
            );
          }
          const slot = c.slot;
          const isBreak = slot.subject?.isBreak || slot.subject?.code === 'LUNCH';
          const clashing = isSlotClashing(validation, dayIdx, slot);
          return (
            <Pressable
              testID={`designer-cell-${dayIdx}-${slot.startTime}`}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${slot.subject?.code || 'Slot'} (${slot.startTime}–${slot.endTime})`}
              onPress={() => setEditingCell({ day: dayIdx, startTime: c.period.startTime, endTime: slot.endTime, slot })}
              style={({ pressed }) => [cellStyles.td, isBreak && { backgroundColor: '#f0e7d5' }, clashing && styles.clash, pressed && cellStyles.pressed]}
            >
              {isBreak ? (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontWeight: weights.heavy, color: '#7b6e59' }}>{slot.subject?.code || 'BREAK'}</Text>
                </View>
              ) : (
                <View style={cellStyles.slotRow}>
                  <View style={cellStyles.avatarWrap}>
                    <FacultyAvatar faculty={slot.faculty} size="cell" />
                  </View>
                  <View style={cellStyles.beside}>
                    <Text style={cellStyles.subject} numberOfLines={1}>
                      {slot.subject?.code || '---'}
                    </Text>
                    <Text style={cellStyles.faculty} numberOfLines={1}>
                      {slot.faculty?.name || 'Unassigned'}
                    </Text>
                    {slot.batchBFaculty ? (
                      <Text style={styles.batchB} numberOfLines={1}>
                        B: {slot.batchBFaculty.name.split(' ').slice(0, 2).join(' ')}
                      </Text>
                    ) : null}
                    <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
                      {c.span > 1 ? <Badge kind="lab">{`Lab (${c.span}P)`}</Badge> : null}
                      {clashing ? <Badge kind="danger">Conflict</Badge> : null}
                    </View>
                  </View>
                </View>
              )}
            </Pressable>
          );
        },
      })),
    };
  });

  return (
    <View testID="timetable-designer">
      <View style={styles.headerBar}>
        <Select
          testID="designer-class"
          label="Select Class:"
          value={selectedClassId}
          onChange={handleClassChange}
          emptyOption="— Choose Class —"
          options={classes.map((c) => ({ value: c.id, label: `${c.label || `Year ${c.year} - ${c.branch} - ${c.section}`} (${c.academicYear})` }))}
        />
        {currentDraft ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <Badge kind="success" testID="draft-badge">{`Draft v${currentDraft.version}`}</Badge>
            <Text style={styles.status}>
              Status: <Text style={{ fontWeight: weights.heavy }}>{currentDraft.status}</Text>
            </Text>
            <Text style={styles.muted}>Updated: {formatTimeOfDay(currentDraft.updatedAt)}</Text>
          </View>
        ) : null}
        {currentDraft ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Button variant="secondary" title="Validate" onPress={handleValidate} disabled={actionLoading} testID="designer-validate" />
            <Button variant="dangerOutline" title="Discard" onPress={handleDiscard} disabled={actionLoading} testID="designer-discard" />
            <Button variant="admin" title={actionLoading ? 'Publishing...' : 'Publish Timetable'} onPress={handlePublish} disabled={actionLoading || !validation.isValid} testID="designer-publish" />
          </View>
        ) : null}
      </View>

      {error ? <Alert type="error">{error}</Alert> : null}

      {validation.clashes && validation.clashes.length > 0 ? (
        <Alert type="error" testID="designer-clashes">
          <Text style={{ color: colors.danger, fontWeight: weights.heavy, fontSize: 14 }}>⚠️ {validation.clashes.length} Timetable Conflict(s) Detected:</Text>
          {validation.clashes.map((c, i) => (
            <Text key={i} style={{ color: colors.danger, fontSize: 13, marginTop: 4 }}>
              • {c.message}
            </Text>
          ))}
        </Alert>
      ) : null}

      {!selectedClassId ? (
        <View style={styles.emptyState}>
          <Text style={styles.muted}>Please select a class above to open or create a timetable draft.</Text>
        </View>
      ) : null}

      {selectedClassId && loading ? <ScheduleState variant="loading" message="Loading timetable draft…" /> : null}

      {selectedClassId && !loading && !currentDraft ? (
        <View style={styles.noDraft} testID="designer-no-draft">
          <Text style={{ fontSize: 40, textAlign: 'center' }}>🎨</Text>
          <Text style={styles.noDraftTitle}>No Active Draft for {selectedClass?.label || 'Selected Class'}</Text>
          <Text style={[styles.muted, { textAlign: 'center' }]}>Create a draft to design and customize this class&apos;s weekly schedule with automatic clash prevention.</Text>
          <View style={{ gap: 10, marginTop: 16 }}>
            <Button variant="admin" title="Start From Published Timetable" onPress={() => handleCreateDraft('published')} disabled={actionLoading} testID="start-published" />
            <Button variant="secondary" title="Start With Blank Timetable" onPress={() => handleCreateDraft('blank')} disabled={actionLoading} testID="start-blank" />
          </View>
        </View>
      ) : null}

      {currentDraft && periods.length > 0 ? (
        <View>
          <MatrixGrid testID="designer-grid" periods={columns} rows={rows} cornerLabel="Day" rowHeight={96} />
          <View style={styles.loadCard}>
            <View style={styles.loadHeader}>
              <Text style={styles.loadTitle}>Faculty Teaching Load in this Draft</Text>
              <Text style={styles.loadCount}>{facultyLoad.length} faculty assigned</Text>
            </View>
            {facultyLoad.length === 0 ? (
              <Text style={{ padding: 20, textAlign: 'center', color: '#9c9483' }}>No faculty assigned to draft yet.</Text>
            ) : (
              facultyLoad.map((f) => (
                <View key={f.id} style={styles.loadRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: weights.heavy, color: colors.ink }}>{f.name}</Text>
                    <Text style={styles.muted}>
                      {f.staffId || '—'} · {Array.from(f.courses).join(', ') || '—'}
                    </Text>
                  </View>
                  <Badge kind="primary">{`${f.periods} ${f.periods === 1 ? 'period' : 'periods'}`}</Badge>
                </View>
              ))
            )}
          </View>
        </View>
      ) : null}

      {editingCell ? (
        <DesignerCellEditor
          cell={editingCell}
          periods={periods}
          subjects={subjects}
          faculty={faculty}
          busyMap={busyMap}
          expectedVersion={currentDraft?.version}
          onSave={handleSaveCell}
          onClear={handleClearCell}
          onClose={() => setEditingCell(null)}
        />
      ) : null}

      <Sheet
        visible={publishModalOpen}
        onClose={() => setPublishModalOpen(false)}
        accent={colors.indigo}
        title="Timetable Successfully Published! 🎉"
        testID="publish-modal"
        footer={<Button variant="admin" title="Close" onPress={() => setPublishModalOpen(false)} />}
      >
        <Text style={{ color: colors.ink, fontSize: 15, lineHeight: 22 }}>The updated schedule is now active on the public timetables portal.</Text>
        {publishWarnings.length > 0 ? (
          <Alert type="warning" style={{ marginTop: 16 }} testID="impact-warnings">
            <Text style={{ color: colors.warningText, fontWeight: weights.heavy }}>Override Impact Notice:</Text>
            <Text style={{ color: colors.warningText, marginTop: 4 }}>The following future-dated CR overrides no longer overlap any timetable slot in the published schedule:</Text>
            {publishWarnings.map((w, idx) => (
              <Text key={idx} style={{ color: colors.warningText, marginTop: 4 }}>
                • <Text style={{ fontWeight: weights.heavy }}>{`${w.date} (${w.startTime}–${w.endTime})`}</Text>: {w.subjectName} ({w.facultyName})
              </Text>
            ))}
            <Text style={{ color: colors.warningText, marginTop: 8, fontSize: 13 }}>These overrides remain preserved in the system for administrative review.</Text>
          </Alert>
        ) : (
          <Text style={{ color: colors.success, fontWeight: weights.semibold, marginTop: 10 }}>All future overrides remain fully aligned with the published slots.</Text>
        )}
      </Sheet>
      {confirmDialog}
    </View>
  );
}

const styles = StyleSheet.create({
  headerBar: { padding: 14, marginBottom: 18, borderWidth: 1, borderColor: colors.panelBorder, backgroundColor: colors.paperLight, ...shadows.small, marginRight: 4 },
  status: { color: colors.ink, fontSize: 13 },
  muted: { color: colors.muted, fontSize: 13 },
  emptyState: { padding: 24, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.panelBorder, alignItems: 'center' },
  noDraft: { padding: 24, borderWidth: 1, borderColor: colors.panelBorder, borderTopWidth: 5, borderTopColor: colors.indigo, backgroundColor: colors.paperLight, ...shadows.medium, gap: 8, marginRight: 4 },
  noDraftTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 22, fontWeight: weights.bold, textAlign: 'center' },
  plus: { color: '#b0a693', fontSize: 24, fontWeight: weights.bold },
  clash: { boxShadow: `inset 0px 0px 0px 2px ${colors.clash}` },
  batchB: { color: colors.indigo, fontSize: 10.5, fontWeight: weights.heavy },
  loadCard: { marginTop: 24, backgroundColor: colors.paperLight, borderWidth: 1, borderColor: colors.line, ...shadows.medium, marginRight: 4 },
  loadHeader: { padding: 14, backgroundColor: '#f1ebd9', borderBottomWidth: 1, borderBottomColor: colors.line, gap: 4 },
  loadTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 17.6, fontWeight: weights.heavy },
  loadCount: { color: '#7b7465', fontSize: 11.5, fontWeight: weights.bold, letterSpacing: 0.6, textTransform: 'uppercase' },
  loadRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: '#ebd9c5' },
});
