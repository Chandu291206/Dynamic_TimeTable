/** Port of pages/HomePage.jsx. */
import { Link, router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Footer from '../components/Footer';
import { Button, Kicker, PaperBackground } from '../components/ui';
import { useClasses } from '../hooks/queries';
import { colors, fonts, shadows, weights } from '../theme';
import { getDefaultClassId } from '../utils/defaultClass';

// sessionStorage('tt_default_redirected') equivalent: once per cold start.
let redirectedThisLaunch = false;

export default function HomePage() {
  const defaultClassId = getDefaultClassId();
  const classes = useClasses();
  const classCount = classes.data?.length || 0;

  useEffect(() => {
    if (defaultClassId && !redirectedThisLaunch) {
      redirectedThisLaunch = true;
      router.push(`/timetable/${defaultClassId}`);
    }
  }, [defaultClassId]);

  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1 }} testID="home-screen">
      <View style={styles.home}>
        <PaperBackground opacity={0.2} />
        <Kicker>GRIET · Academic rhythm</Kicker>
        <Text style={styles.h1} accessibilityRole="header">
          Your day, <Text style={styles.em}>on time.</Text>
        </Text>
        <Text style={styles.lede}>
          A clear view of the timetable for the class you belong to—built for focused mornings, smoother transitions, and fewer missed periods.
        </Text>

        <View style={styles.panel}>
          <Text style={styles.fieldLabel}>Institutional Timetable Directory</Text>
          <Text style={styles.fieldDesc}>Browse schedules across all academic years, branches, and sections in the timetable matrix.</Text>
          {classes.isSuccess && classCount > 0 ? (
            <View style={styles.activePill}>
              <Text style={styles.activePillText}>
                ● {classCount} published {classCount === 1 ? 'class' : 'classes'} available
              </Text>
            </View>
          ) : null}
          <Button testID="home-view-all" title="View all timetables →" onPress={() => router.push('/timetables')} style={styles.cta} textStyle={{ fontSize: 16.8 }} />
          {defaultClassId ? (
            <Link href={`/timetable/${defaultClassId}`} asChild>
              <Pressable accessibilityRole="link" style={{ alignSelf: 'flex-end', marginTop: 10 }}>
                <Text style={styles.textLink}>★ Open my default timetable →</Text>
              </Pressable>
            </Link>
          ) : null}
        </View>

        <View style={styles.factStrip} accessibilityLabel="Service highlights">
          {[
            ['01', 'Live class list'],
            ['02', 'Daily & weekly view'],
            ['03', 'Verified faculty profiles'],
          ].map(([n, label]) => (
            <View key={n} style={styles.fact}>
              <Text style={styles.factNum}>{n}</Text>
              <Text style={styles.factText}>{label}</Text>
            </View>
          ))}
        </View>
      </View>
      <Footer />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  home: { flexGrow: 1, minHeight: 625, paddingTop: 68, paddingBottom: 72, paddingHorizontal: 20 },
  h1: {
    color: colors.ink,
    fontFamily: fonts.display,
    fontSize: 53.6,
    fontWeight: weights.bold,
    letterSpacing: -4,
    lineHeight: 52,
    paddingTop: 4,
  },
  em: { color: colors.saffron, fontStyle: 'italic' },
  lede: { marginTop: 27, color: colors.lede, fontSize: 17.3, lineHeight: 29.4 },
  panel: {
    marginTop: 48,
    padding: 25,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderLeftWidth: 5,
    borderLeftColor: colors.saffron,
    backgroundColor: colors.paperLight,
    ...shadows.panel,
    marginRight: 10,
  },
  fieldLabel: { marginBottom: 2, color: colors.ink, fontSize: 13.3, fontWeight: weights.heavy, letterSpacing: 0.66 },
  fieldDesc: { marginTop: 5, marginBottom: 10, color: colors.muted, fontSize: 15.2, lineHeight: 22.8 },
  activePill: { alignSelf: 'flex-start', paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999, backgroundColor: '#e6f4ea', marginBottom: 20 },
  activePillText: { color: '#137333', fontSize: 12.2, fontWeight: weights.bold },
  cta: { minHeight: 54, alignSelf: 'stretch', marginTop: 4 },
  textLink: { color: colors.saffronDark, fontSize: 14, fontWeight: weights.bold, textDecorationLine: 'underline' },
  factStrip: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 24, rowGap: 16, marginTop: 56 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  factNum: { color: colors.saffron, fontSize: 20, fontWeight: weights.heavy },
  factText: { color: colors.muted, fontSize: 12.5, fontWeight: weights.bold, letterSpacing: 0.6, textTransform: 'uppercase' },
});
