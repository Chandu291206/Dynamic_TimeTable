/**
 * Port of admin/UploadExcelModal.jsx. <input type=file>/drag-drop → expo-document-picker;
 * file bytes read with expo-file-system; parsing via the shared SheetJS converter.
 * "Download JSON" → writes a .json to the cache dir and opens the Android share sheet.
 */
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { uploadTimetable } from '../api/admin';
import { LONG_REQUEST_MS } from '../api/client';
import Sheet from '../components/Sheet';
import { Alert, Button, FieldLabel, TextButton } from '../components/ui';
import { colors, fonts, weights } from '../theme';
import { convertExcelBase64, formatUploadError } from '../utils/timetableImport';

export const EXCEL_MIME = ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel'];

export default function UploadExcelModal({ isOpen, onClose, onSuccess }) {
  const [fileName, setFileName] = useState('');
  const [classesData, setClassesData] = useState(null);
  const [parsingError, setParsingError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [showJsonPreview, setShowJsonPreview] = useState(false);

  const handlePick = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: EXCEL_MIME, copyToCacheDirectory: true });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    setFileName(asset.name);
    setParsingError('');
    setUploadError('');
    setClassesData(null);
    try {
      const base64 = await new File(asset.uri).base64();
      const { classes, error } = convertExcelBase64(base64);
      if (error) setParsingError(error);
      else setClassesData(classes);
    } catch (err) {
      setParsingError(`Failed to process Excel workbook: ${err.message || String(err)}`);
    }
  };

  const handleDownloadJson = async () => {
    if (!classesData) return;
    const name = fileName ? `${fileName.replace(/\.[^/.]+$/, '')}.json` : 'converted_timetables.json';
    const file = new File(Paths.cache, name);
    file.create({ overwrite: true });
    await file.write(JSON.stringify(classesData, null, 2));
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save converted timetable JSON' });
    }
  };

  const handleSubmit = async () => {
    if (!classesData || classesData.length === 0) {
      setUploadError('Please select a valid Excel timetable file first.');
      return;
    }
    setSubmitting(true);
    setUploadError('');
    try {
      const res = await uploadTimetable(classesData, { timeoutMs: LONG_REQUEST_MS });
      onSuccess?.(res?.message || `Successfully imported ${classesData.length} classes from Excel.`, res?.data);
      handleClear();
      onClose();
    } catch (err) {
      setUploadError(formatUploadError(err, 'Failed to upload converted timetable.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleClear = () => {
    setFileName('');
    setClassesData(null);
    setParsingError('');
    setUploadError('');
    setShowJsonPreview(false);
  };

  const totalCourses = classesData ? classesData.reduce((acc, c) => acc + (Array.isArray(c.courses) ? c.courses.length : 0), 0) : 0;
  const first = classesData?.[0];

  return (
    <Sheet
      visible={isOpen}
      onClose={onClose}
      eyebrow="Academic Excel Workbook Import"
      title="Upload & Convert Timetable (.xlsx)"
      testID="upload-excel-modal"
      footer={
        <>
          <Button variant="secondary" title="Cancel" onPress={onClose} disabled={submitting} />
          <Button
            title={submitting ? 'Importing Classes...' : `🚀 Import ${classesData ? classesData.length : ''} Classes into Database`}
            onPress={handleSubmit}
            disabled={submitting || !classesData || classesData.length === 0}
            testID="excel-import"
          />
        </>
      }
    >
      <Text style={styles.subtitle}>Automatically converts departmental Excel timetable sheets into structured timetable objects for database import or JSON export.</Text>
      {uploadError ? <Alert type="error">{uploadError}</Alert> : null}
      {parsingError ? <Alert type="error">{parsingError}</Alert> : null}

      <FieldLabel>Select Timetable Excel File (.xlsx)</FieldLabel>
      <Pressable accessibilityRole="button" onPress={handlePick} disabled={submitting} style={styles.dropZone} testID="pick-excel">
        <Text style={{ fontSize: 30 }}>📊</Text>
        <Text style={styles.prompt}>{fileName ? `Selected: ${fileName}` : 'Tap to choose an Excel (.xlsx) timetable file'}</Text>
        <Text style={styles.hint}>Automatically parses all sheets, schedules, periods, coordinators, labs & almanac</Text>
      </Pressable>

      {classesData && classesData.length > 0 ? (
        <View style={styles.preview} testID="excel-preview">
          <Text style={styles.previewHeading}>✓ Converted {classesData.length} Classes from Excel</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 10 }}>
            <Button mini variant="secondary" title="📥 Download JSON" onPress={handleDownloadJson} />
            <Button mini variant="secondary" title={showJsonPreview ? 'Hide JSON' : 'View JSON'} onPress={() => setShowJsonPreview(!showJsonPreview)} />
            <TextButton title="Clear" onPress={handleClear} style={{ alignSelf: 'center' }} />
          </View>
          <View style={styles.stats}>
            {[
              ['Academic Year', first.academic_year || 'N/A'],
              ['Semester', first.semester || 'N/A'],
              ['Classes Detected', `${classesData.length} Classes`],
              ['Total Courses', `${totalCourses} Subjects`],
              ['Effective From', first.effective_from || 'N/A'],
              ['Periods / Day', `${first.working_hours?.periods?.length || 7} Periods`],
            ].map(([k, v]) => (
              <View key={k} style={styles.stat}>
                <Text style={styles.statLabel}>{k}</Text>
                <Text style={styles.statValue}>{String(v)}</Text>
              </View>
            ))}
          </View>
          <Text style={[styles.statLabel, { marginTop: 10, marginBottom: 6 }]}>Classes to Import:</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {classesData.map((c, idx) => (
              <Text key={idx} style={styles.chip}>
                {c.branch} {c.classroom?.class_coordinator ? `(Coord: ${c.classroom.class_coordinator})` : ''}
              </Text>
            ))}
          </View>
          {showJsonPreview ? (
            <View style={{ marginTop: 14 }}>
              <FieldLabel>Converted JSON Payload (Array of Objects):</FieldLabel>
              <TextInput editable={false} multiline style={styles.json} value={JSON.stringify(classesData, null, 2).slice(0, 20000)} />
            </View>
          ) : null}
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 21, marginBottom: 18 },
  dropZone: { alignItems: 'center', gap: 6, padding: 22, marginBottom: 16, borderWidth: 2, borderStyle: 'dashed', borderColor: '#c0b4a1', backgroundColor: '#fdfaf3' },
  prompt: { color: colors.ink, fontSize: 14.5, fontWeight: weights.bold, textAlign: 'center' },
  hint: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  preview: { padding: 14, borderWidth: 1, borderColor: '#94bba8', backgroundColor: '#f1f8f4' },
  previewHeading: { color: colors.success, fontWeight: weights.heavy, fontSize: 14 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { width: '48%', padding: 9, backgroundColor: colors.white, borderWidth: 1, borderColor: '#dcd1be' },
  statLabel: { color: colors.dtLabel, fontSize: 10.5, fontWeight: weights.heavy, letterSpacing: 0.8, textTransform: 'uppercase' },
  statValue: { color: colors.ink, fontSize: 13.5, fontWeight: weights.bold, marginTop: 2 },
  chip: { paddingVertical: 4, paddingHorizontal: 9, backgroundColor: '#f4ede1', borderWidth: 1, borderColor: '#dcd1be', fontSize: 12.5, fontWeight: weights.bold, color: colors.ink },
  json: { minHeight: 160, maxHeight: 260, padding: 10, borderWidth: 1, borderColor: colors.inputBorderAlt, backgroundColor: colors.white, fontFamily: fonts.mono, fontSize: 11.5, color: colors.ink, textAlignVertical: 'top' },
});
