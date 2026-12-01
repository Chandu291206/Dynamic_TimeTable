/**
 * Replacement for <select>: a field that opens a searchable list in a bottom panel.
 * Supports disabled options with a reason suffix (designer "[BUSY: …]" faculty), and an empty option.
 * Inside a Sheet the panel renders through the sheet's overlay host (see OverlayHost.jsx).
 *
 * options: [{ value, label, disabled?, reason? }]
 */
import { useEffect, useId, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fontSizes, weights } from '../theme';
import { useOverlay } from './OverlayHost';
import { FieldLabel } from './ui';

function PickerPanel({ title, options, value, showSearch, onPick, onClose, bottomInset }) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.value === '' || `${o.label} ${o.reason || ''}`.toLowerCase().includes(q));
  }, [options, query]);

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close list" />
      <View style={[styles.sheet, { paddingBottom: Math.max(bottomInset, 10) }]} testID="select-panel">
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle} numberOfLines={1}>
            {title || 'Select'}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={10} style={styles.close}>
            <Text style={{ fontSize: 22, color: colors.ink }}>×</Text>
          </Pressable>
        </View>
        {showSearch ? (
          <TextInput value={query} onChangeText={setQuery} placeholder="Filter list..." placeholderTextColor="#9c9483" style={styles.search} autoCorrect={false} testID="select-search" />
        ) : null}
        <FlatList
          data={filtered}
          keyExtractor={(o) => o.value || '__empty'}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={30}
          renderItem={({ item }) => {
            const isSel = item.value === String(value ?? '');
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: !!item.disabled, selected: isSel }}
                disabled={item.disabled}
                onPress={() => onPick(item.value)}
                style={({ pressed }) => [styles.option, isSel && styles.optionSelected, pressed && { backgroundColor: '#ede4d2' }]}
              >
                <Text style={[styles.optionText, item.disabled && styles.optionDisabled, isSel && { fontWeight: weights.heavy }]}>
                  {item.label}
                  {item.reason ? <Text style={styles.reason}> {item.reason}</Text> : null}
                </Text>
              </Pressable>
            );
          }}
          ListEmptyComponent={<Text style={[styles.optionText, { padding: 16, color: colors.muted }]}>No matches.</Text>}
        />
      </View>
    </View>
  );
}

export default function Select({
  label,
  hint,
  value,
  options = [],
  onChange,
  placeholder = '— Select —',
  emptyOption, // e.g. '-- No faculty / TBA --'; selecting it yields ''
  searchable,
  disabled = false,
  error,
  style,
  testID,
}) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const overlay = useOverlay();
  const overlayId = useId();
  const showSearch = searchable ?? options.length > 10;

  const all = useMemo(() => {
    const list = options.map((o) => ({ ...o, value: String(o.value) }));
    return emptyOption !== undefined ? [{ value: '', label: emptyOption }, ...list] : list;
  }, [options, emptyOption]);

  const selected = all.find((o) => o.value === String(value ?? ''));
  const display = selected ? selected.label : placeholder;

  const panel = open ? (
    <PickerPanel
      title={label}
      options={all}
      value={value}
      showSearch={showSearch}
      bottomInset={insets.bottom}
      onClose={() => setOpen(false)}
      onPick={(v) => {
        onChange?.(v);
        setOpen(false);
      }}
    />
  ) : null;

  // Inside a Sheet: render the panel through the sheet's overlay host (no nested Modal).
  useEffect(() => {
    if (!overlay) return undefined;
    if (panel) overlay.show(overlayId, panel);
    else overlay.hide(overlayId);
    return undefined;
  });
  useEffect(() => () => overlay?.hide(overlayId), [overlay, overlayId]);

  return (
    <View style={[styles.group, style]}>
      {label ? <FieldLabel hint={hint}>{label}</FieldLabel> : null}
      <Pressable
        testID={testID}
        accessibilityRole="combobox"
        accessibilityLabel={label}
        accessibilityValue={{ text: display }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.field, pressed && { backgroundColor: '#f7f1e4' }, disabled && { opacity: 0.6 }, error && { borderColor: colors.danger }]}
      >
        <Text numberOfLines={2} style={[styles.fieldText, !selected && { color: '#9c9483' }]}>
          {display}
        </Text>
        <Text style={styles.chevron}>▾</Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {!overlay ? (
        <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)} statusBarTranslucent navigationBarTranslucent>
          {panel}
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { marginBottom: 16 },
  field: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.inputBorderAlt,
    backgroundColor: colors.inputBg,
  },
  fieldText: { flex: 1, color: colors.ink, fontSize: 15 },
  chevron: { marginLeft: 8, color: colors.muted, fontSize: 14 },
  error: { marginTop: 6, color: colors.danger, fontSize: fontSizes.label, fontWeight: weights.bold },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '80%',
    backgroundColor: colors.paperLight,
    borderTopWidth: 6,
    borderTopColor: colors.saffron,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
  sheetTitle: { flex: 1, color: colors.ink, fontSize: 15, fontWeight: weights.heavy, letterSpacing: 0.6 },
  close: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
  search: { margin: 12, minHeight: 44, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.inputBorderAlt, backgroundColor: colors.inputBg, color: colors.ink },
  option: { paddingVertical: 14, paddingHorizontal: 18, borderBottomWidth: 1, borderBottomColor: '#ede4d2' },
  optionSelected: { backgroundColor: '#fdf0e6', borderLeftWidth: 4, borderLeftColor: colors.saffron },
  optionText: { color: colors.ink, fontSize: 15, lineHeight: 21 },
  optionDisabled: { color: '#a99d8b' },
  reason: { color: colors.danger, fontWeight: weights.heavy, fontSize: 13 },
});
