/**
 * Bottom sheet modal — the mobile form of .faculty-dialog / .admin-modal-card / .designer-modal-content.
 * Matches the web's <600px dialog: full width, slides up, 6px saffron top border, solid ink shadow above.
 */
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fontSizes, shadows, weights } from '../theme';
import { OverlayHost } from './OverlayHost';

export default function Sheet({ visible, onClose, eyebrow, title, children, footer, accent = colors.saffron, testID, maxHeight = '88%' }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <OverlayHost>
        <KeyboardAvoidingView behavior="padding" style={styles.flex}>
          <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close dialog" />
          <View testID={testID} style={[styles.sheet, { borderTopColor: accent, maxHeight, paddingBottom: Math.max(insets.bottom, 12) }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close} hitSlop={8}>
              <Text style={styles.closeText}>×</Text>
            </Pressable>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
              {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
              {title ? <Text style={styles.title}>{title}</Text> : null}
              {children}
            </ScrollView>
            {footer ? <View style={styles.footer}>{footer}</View> : null}
          </View>
        </KeyboardAvoidingView>
      </OverlayHost>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  backdrop: { ...StyleSheet.absoluteFillObject },
  sheet: {
    width: '100%',
    backgroundColor: colors.paperLight,
    borderTopWidth: 6,
    borderColor: '#b7a891',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    ...shadows.sheet,
  },
  body: { paddingTop: 30, paddingHorizontal: 21, paddingBottom: 20 },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 21,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  close: {
    position: 'absolute',
    top: 12,
    right: 14,
    zIndex: 2,
    width: 35,
    height: 35,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 24, lineHeight: 26, color: colors.ink },
  eyebrow: {
    marginBottom: 18,
    color: colors.saffronDark,
    fontSize: 11.2,
    fontWeight: weights.heavy,
    letterSpacing: 1.45,
    textTransform: 'uppercase',
    paddingRight: 40,
  },
  title: {
    marginBottom: 14,
    paddingRight: 40,
    color: colors.ink,
    fontSize: fontSizes.h3,
    fontWeight: weights.bold,
    fontFamily: 'serif',
    letterSpacing: -0.6,
  },
});
