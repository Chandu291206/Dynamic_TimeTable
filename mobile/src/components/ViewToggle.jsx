/** .view-mode-toggle segmented control. */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, weights } from '../theme';

export default function ViewToggle({ options, value, onChange, style, scroll = false }) {
  return (
    <View style={[styles.wrap, scroll && { flexWrap: 'wrap' }, style]} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            testID={`view-toggle-${o.value}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.value)}
            style={[styles.btn, active && styles.active]}
          >
            <Text style={[styles.text, active && { fontWeight: weights.heavy }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignSelf: 'flex-start', backgroundColor: '#e7decb', padding: 3, borderWidth: 1, borderColor: '#c9baa3', borderRadius: 4 },
  btn: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 3 },
  active: { backgroundColor: colors.paperLight, boxShadow: '0px 1px 4px 0px rgba(0,0,0,0.12)' },
  text: { color: colors.ink, fontSize: 13.1, fontWeight: weights.bold },
});
