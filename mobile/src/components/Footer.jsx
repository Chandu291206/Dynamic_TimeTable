/** Port of components/Footer.jsx (≤768px stacked layout). */
import { StyleSheet, Text, View } from 'react-native';
import { colors, weights } from '../theme';

export default function Footer() {
  return (
    <View style={styles.footer}>
      <Text style={styles.text}>
        <Text style={styles.rule}>GRIET</Text> · Academic timetable service
      </Text>
      <Text style={styles.text}>Plan clearly. Arrive prepared.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.footerBg, paddingVertical: 16, paddingHorizontal: 12, gap: 6 },
  text: { color: colors.footerText, fontSize: 12.8 },
  rule: { color: colors.saffronDark, fontWeight: weights.heavy },
});
