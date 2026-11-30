/** Port of components/Toast.jsx — same API: success/error/warning/info/showToast. */
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeOutRight, SlideInRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, shadows, weights } from '../theme';

const ToastContext = createContext(null);

const ACCENT = { success: colors.success, error: colors.danger, info: colors.saffron };
const ICON = { success: '✓', error: '⚠', info: 'ℹ' };

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const insets = useSafeAreaInsets();

  const removeToast = useCallback((id) => setToasts((prev) => prev.filter((t) => t.id !== id)), []);

  const addToast = useCallback(
    (message, type = 'info', durationMs = 4000) => {
      const id = Date.now() + Math.random().toString(36).substring(2, 9);
      setToasts((prev) => [...prev, { id, message, type }]);
      if (durationMs > 0) setTimeout(() => removeToast(id), durationMs);
    },
    [removeToast]
  );

  const toast = useMemo(
    () => ({
      showToast: (msg, type = 'info', duration) => addToast(msg, type === 'warning' ? 'error' : type, duration),
      success: (msg, duration) => addToast(msg, 'success', duration),
      error: (msg, duration) => addToast(msg, 'error', duration),
      warning: (msg, duration) => addToast(msg, 'error', duration),
      info: (msg, duration) => addToast(msg, 'info', duration),
    }),
    [addToast]
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <View pointerEvents="box-none" style={[styles.container, { bottom: insets.bottom + 16 }]} accessibilityLiveRegion="polite">
        {toasts.map((t) => (
          <Animated.View key={t.id} entering={SlideInRight.duration(220)} exiting={FadeOutRight} style={[styles.item, { borderLeftColor: ACCENT[t.type] || colors.indigo }]} testID={`toast-${t.type}`}>
            <Text style={[styles.icon, { color: ACCENT[t.type] }]}>{ICON[t.type] || 'ℹ'}</Text>
            <Text style={styles.message}>{t.message}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Dismiss notification" onPress={() => removeToast(t.id)} hitSlop={10}>
              <Text style={styles.close}>×</Text>
            </Pressable>
          </Animated.View>
        ))}
      </View>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    return {
      showToast: (msg) => console.log('[Toast]', msg),
      success: (msg) => console.log('[Toast SUCCESS]', msg),
      error: (msg) => console.error('[Toast ERROR]', msg),
      warning: (msg) => console.warn('[Toast WARNING]', msg),
      info: (msg) => console.log('[Toast INFO]', msg),
    };
  }
  return context;
}

const styles = StyleSheet.create({
  container: { position: 'absolute', left: 16, right: 16, gap: 10, zIndex: 1000, elevation: 1000 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 18,
    backgroundColor: colors.paperLight,
    borderWidth: 1,
    borderColor: colors.line,
    borderLeftWidth: 5,
    ...shadows.toast,
  },
  icon: { fontWeight: weights.heavy, fontSize: 17 },
  message: { flex: 1, color: colors.ink, fontSize: 14, fontWeight: weights.semibold, lineHeight: 19.6 },
  close: { fontSize: 20, color: colors.muted, paddingHorizontal: 4 },
});
