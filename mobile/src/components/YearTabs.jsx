/** .directory-year-bar / .directory-year-btn — shared by All Timetables and Live Monitor. */
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, weights } from '../theme';

export const YEAR_TABS = [
  { id: 'ALL', label: 'All Years' },
  { id: '1', label: 'Year I' },
  { id: '2', label: 'Year II' },
  { id: '3', label: 'Year III' },
  { id: '4', label: 'Year IV' },
];

export function PillTabs({ tabs, value, onChange, testIDPrefix = 'tab' }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
      {tabs.map((tab) => {
        const active = value === tab.id;
        return (
          <Pressable
            key={tab.id}
            testID={`${testIDPrefix}-${tab.id}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(tab.id)}
            style={[styles.btn, active && styles.btnActive]}
          >
            <Text style={[styles.btnText, active && { color: colors.white }]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export default function YearTabs({ label = 'Filter by Year:', value, onChange, tabs = YEAR_TABS, right, style }) {
  return (
    <View style={[styles.bar, style]}>
      <Text style={styles.label}>{label}</Text>
      <PillTabs tabs={tabs} value={value} onChange={onChange} testIDPrefix="year" />
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { gap: 10, marginBottom: 20, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: '#f7f2e7', borderWidth: 1, borderColor: colors.line },
  label: { color: colors.ink, fontSize: 12.5, fontWeight: weights.heavy, letterSpacing: 0.6 },
  tabs: { gap: 6 },
  btn: { paddingVertical: 7, paddingHorizontal: 12, borderWidth: 1, borderColor: '#c0b4a1', backgroundColor: colors.inputBg },
  btnActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  btnText: { color: colors.ink, fontSize: 13.1, fontWeight: weights.bold },
});
