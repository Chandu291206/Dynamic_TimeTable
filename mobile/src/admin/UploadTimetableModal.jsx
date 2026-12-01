/** Port of admin/UploadTimetableModal.jsx (pick a .json file or paste JSON; same preview & errors). */
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { uploadTimetable } from '../api/admin';
import { LONG_REQUEST_MS } from '../api/client';
import Sheet from '../components/Sheet';
import { Alert, Button, FieldLabel, TextButton, TextField } from '../components/ui';
import { colors, weights } from '../theme';
import { formatUploadError, parseTimetableJsonPreview } from '../utils/timetableImport';

export default function UploadTimetableModal({ isOpen, onClose, onSuccess }) {
  const [jsonText, setJsonText] = useState('');
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState(null);
  const [parsingError, setParsingError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const parseAndPreview = (text, name = '') => {
    setJsonText(text);
    setUploadError('');
    if (name) setFileName(name);
    const { preview: p, error } = parseTimetableJsonPreview(text);
    setPreview(p);
    setParsingError(error);
  };

  const handlePick = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
    if (result.canceled || !result.assets?.[0]) return;
    try {
      const text = await new File(result.assets[0].uri).text();
      parseAndPreview(text, result.assets[0].name);
    } catch {
      setUploadError('Failed to read selected file.');
    }
  };

  const handleClear = () => {
    setJsonText('');
    setFileName('');
    setPreview(null);
    setParsingError('');
    setUploadError('');
  };

  const handleSubmit = async () => {
    if (!jsonText.trim()) {
      setUploadError('Please select a JSON file or paste timetable JSON text.');
      return;
    }
    let payload = null;
    try {
      payload = JSON.parse(jsonText);
    } catch (err) {
      setUploadError(`Cannot parse JSON: ${err.message}`);
      return;
    }
    setSubmitting(true);
    setUploadError('');
    try {
      const res = await uploadTimetable(payload, { timeoutMs: LONG_REQUEST_MS });
      onSuccess?.(res?.message || 'Timetable uploaded successfully.', res?.data);
      handleClear();
      onClose();
    } catch (err) {
      setUploadError(formatUploadError(err, 'Failed to upload timetable.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet
      visible={isOpen}
      onClose={onClose}
      eyebrow="Academic Timetable Import"
      title="Upload Class Timetable"
      testID="upload-json-modal"
      footer={
        <>
          <Button variant="secondary" title="Cancel" onPress={onClose} disabled={submitting} />
          <Button title={submitting ? 'Importing…' : 'Import & Sync Timetable'} onPress={handleSubmit} disabled={submitting || !preview || Boolean(parsingError)} testID="json-import" />
        </>
      }
    >
      <Text style={styles.subtitle}>Import or sync any class&apos;s weekly schedule using the standard institutional JSON schema.</Text>
      {uploadError ? <Alert type="error">{uploadError}</Alert> : null}
      {parsingError ? <Alert type="error">{parsingError}</Alert> : null}

      <FieldLabel>Select Timetable JSON File</FieldLabel>
      <Pressable accessibilityRole="button" onPress={handlePick} disabled={submitting} style={styles.dropZone} testID="pick-json">
        <Text style={{ fontSize: 30 }}>📁</Text>
        <Text style={styles.prompt}>{fileName ? `Selected: ${fileName}` : 'Tap to browse and select a .json timetable file'}</Text>
        <Text style={styles.hint}>Supports full institutional JSON schema</Text>
      </Pressable>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <FieldLabel>Or Paste Timetable JSON Content</FieldLabel>
        {jsonText ? <TextButton title="Clear" onPress={handleClear} /> : null}
      </View>
      <TextField
        testID="json-text"
        multiline
        value={jsonText}
        onChangeText={(t) => parseAndPreview(t)}
        editable={!submitting}
        placeholder='{ "academic_year": "2026-27", "semester": "II Year I Semester", "branch": "CSE I", ... }'
        autoCapitalize="none"
        autoCorrect={false}
      />

      {preview ? (
        <View style={styles.preview} testID="json-preview">
          <Text style={styles.previewHeading}>
            {preview.isBatch ? `✓ Detected Combined Batch File (${preview.batchCount} Class Timetables)` : '✓ Detected Timetable Details'}
          </Text>
          {[
            [preview.isBatch ? 'Classes in File' : 'Class', preview.isBatch ? `${preview.batchCount} Classes (${preview.branch})` : `${preview.branch} (${preview.semester})`],
            ['Academic Year', preview.academicYear],
            ['Room / Hall', preview.theoryRoom],
            [
              'Schedule Breakdown',
              preview.isBatch
                ? `${preview.batchCount} Timetables · ${preview.totalCourses} Total Courses · ${preview.totalPeriods} Period Definitions`
                : `${preview.totalDays} Days · ${preview.totalPeriods} Periods · ${preview.totalCourses} Courses`,
            ],
          ].map(([k, v]) => (
            <View key={k} style={{ marginTop: 8 }}>
              <Text style={styles.label}>{k}</Text>
              <Text style={styles.val}>{v}</Text>
            </View>
          ))}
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
  label: { color: colors.dtLabel, fontSize: 10.5, fontWeight: weights.heavy, letterSpacing: 0.8, textTransform: 'uppercase' },
  val: { color: colors.ink, fontSize: 13.5, fontWeight: weights.bold },
});
