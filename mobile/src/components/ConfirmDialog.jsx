/** Port of components/ConfirmDialog.jsx (same props and default copy). Android back = cancel. */
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, shadows, weights } from '../theme';
import { Button } from './ui';

export default function ConfirmDialog({
  isOpen,
  title = 'Are you sure?',
  message = 'This action cannot be undone.',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}) {
  return (
    <Modal visible={!!isOpen} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityLabel="Dismiss" />
        <View accessibilityRole="alert" style={[styles.dialog, danger && { borderTopColor: colors.danger }]}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.desc}>{message}</Text>
          <View style={styles.actions}>
            <Button variant="secondary" title={cancelText} onPress={onCancel} disabled={busy} style={{ flexGrow: 1 }} />
            <Button variant={danger ? 'danger' : 'primary'} title={confirmText} onPress={onConfirm} loading={busy} style={{ flexGrow: 1 }} testID="confirm-dialog-confirm" />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.scrim, alignItems: 'center', justifyContent: 'center', padding: 20 },
  dialog: {
    width: '100%',
    maxWidth: 480,
    padding: 28,
    borderWidth: 1,
    borderColor: '#b7a891',
    borderTopWidth: 6,
    borderTopColor: colors.indigo,
    backgroundColor: colors.paperLight,
    ...shadows.dialog,
  },
  title: { marginBottom: 12, color: colors.ink, fontFamily: fonts.display, fontSize: 26, fontWeight: weights.bold, letterSpacing: -1, lineHeight: 29 },
  desc: { marginBottom: 26, color: colors.muted, fontSize: 14.7, lineHeight: 23.5 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 12 },
});
