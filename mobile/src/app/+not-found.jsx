/** Port of pages/PlaceholderPage.jsx kind="notFound". */
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Kicker, PaperBackground } from '../components/ui';
import { colors, fonts, shadows, weights } from '../theme';

export default function NotFound() {
  return (
    <View style={styles.wrap}>
      <PaperBackground />
      <View style={styles.card}>
        <Kicker>GRIET · Timetable</Kicker>
        <Text style={styles.h1}>Page not found</Text>
        <Text style={styles.p}>This address does not belong to the timetable service.</Text>
        <Button title="Back to classes" onPress={() => router.replace('/')} style={{ marginTop: 28, alignSelf: 'flex-start' }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', padding: 20 },
  card: { padding: 32, borderTopWidth: 6, borderTopColor: colors.indigo, backgroundColor: colors.paperLight, ...shadows.placeholder, marginRight: 12 },
  h1: { marginTop: 6, marginBottom: 16, color: colors.ink, fontFamily: fonts.display, fontSize: 40, fontWeight: weights.bold, letterSpacing: -2.2, lineHeight: 40 },
  p: { color: colors.muted, fontSize: 16, lineHeight: 27 },
});
