/**
 * Replacement for <input type="date"> / <input type="time"> using the native Android picker dialog.
 * value: 'YYYY-MM-DD' (date) or 'HH:MM' (time). Times are wall-clock values; no timezone conversion.
 */
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, weights } from '../theme';
import { FieldLabel } from './ui';

const pad = (n) => String(n).padStart(2, '0');

function toDate(mode, value) {
  if (mode === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value || '')) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0);
  }
  if (mode === 'time' && /^\d{2}:\d{2}$/.test(value || '')) {
    const [h, mi] = value.split(':').map(Number);
    const d = new Date();
    d.setHours(h, mi, 0, 0);
    return d;
  }
  return new Date();
}

export function openPicker(mode, value, onChange) {
  if (Platform.OS !== 'android') return;
  DateTimePickerAndroid.open({
    mode,
    value: toDate(mode, value),
    is24Hour: true,
    onChange: (event, date) => {
      if (event.type !== 'set' || !date) return;
      if (mode === 'date') onChange(`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`);
      else onChange(`${pad(date.getHours())}:${pad(date.getMinutes())}`);
    },
  });
}

export default function DateTimeField({ label, mode = 'date', value, onChange, disabled, error, style, testID, uppercaseLabel = false, display }) {
  return (
    <View style={[{ marginBottom: 16 }, style]}>
      {label ? <FieldLabel style={uppercaseLabel && styles.upper}>{label}</FieldLabel> : null}
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${label || mode}: ${value || 'not set'}`}
        disabled={disabled}
        onPress={() => openPicker(mode, value, onChange)}
        style={({ pressed }) => [styles.field, pressed && { backgroundColor: '#f7f1e4' }, error && { borderColor: colors.danger }, disabled && { opacity: 0.6 }]}
      >
        <Text style={styles.value}>{display ? display(value) : value || (mode === 'date' ? 'Select date' : 'HH:MM')}</Text>
        <Text style={styles.icon}>{mode === 'date' ? '📅' : '🕘'}</Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.paperLight,
  },
  value: { color: colors.ink, fontWeight: weights.bold, fontSize: 15 },
  icon: { fontSize: 15 },
  upper: { textTransform: 'uppercase', fontSize: 12.5, letterSpacing: 0.9 },
  error: { marginTop: 6, color: colors.danger, fontSize: 13, fontWeight: weights.bold },
});
