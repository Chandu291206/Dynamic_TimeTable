/** Port of pages/AllTimetablesPage.jsx — "GRIET Timetables" catalogue (Matrix Grid / Columns Table). */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import ViewToggle from '../components/ViewToggle';
import YearTabs from '../components/YearTabs';
import { Alert, Badge, Button, Kicker, PaperBackground, ScheduleState } from '../components/ui';
import { useClasses } from '../hooks/queries';
import { formatDefaultTheoryRoom } from '../shared/roomUtils';
import { colors, fonts, shadows, weights } from '../theme';

const ROMAN = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' };

export function filterClasses(classes, yearFilter, branchQuery) {
  return classes.filter((cls) => {
    if (yearFilter !== 'ALL' && String(cls.year) !== String(yearFilter)) return false;
    if (branchQuery.trim()) {
      const q = branchQuery.trim().toLowerCase();
      const match = [cls.branch, cls.section, cls.label].some((v) => (v || '').toLowerCase().includes(q));
      if (!match) return false;
    }
    return true;
  });
}

export function groupByYearBranch(filtered) {
  const grouped = { 1: {}, 2: {}, 3: {}, 4: {} };
  filtered.forEach((cls) => {
    const y = cls.year || 1;
    if (!grouped[y]) grouped[y] = {};
    const b = cls.branch || 'General';
    if (!grouped[y][b]) grouped[y][b] = [];
    grouped[y][b].push(cls);
  });
  Object.keys(grouped).forEach((y) => Object.keys(grouped[y]).forEach((b) => grouped[y][b].sort((a, c) => String(a.section).localeCompare(String(c.section)))));
  return grouped;
}

export default function AllTimetablesPage() {
  const classesQuery = useClasses();
  const classes = useMemo(() => classesQuery.data || [], [classesQuery.data]);
  const [yearFilter, setYearFilter] = useState('ALL');
  const [branchQuery, setBranchQuery] = useState('');
  const [viewMode, setViewMode] = useState('matrix');
  const [expandedBranches, setExpandedBranches] = useState({});

  const filteredClasses = useMemo(() => filterClasses(classes, yearFilter, branchQuery), [classes, yearFilter, branchQuery]);
  const matrixData = useMemo(() => groupByYearBranch(filteredClasses), [filteredClasses]);

  const toggleBranch = (yearNum, branchName) =>
    setExpandedBranches((prev) => {
      if (prev[yearNum] === branchName) {
        const next = { ...prev };
        delete next[yearNum];
        return next;
      }
      return { ...prev, [yearNum]: branchName };
    });

  const openClass = (id) => router.push(`/timetable/${id}`);
  const loading = classesQuery.isPending;
  const error = classesQuery.isError && !classesQuery.data ? classesQuery.error?.message || 'Failed to retrieve classes.' : '';

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground opacity={0.15} />
      <ScrollView
        testID="all-timetables"
        stickyHeaderIndices={[1]}
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={classesQuery.isRefetching} onRefresh={() => classesQuery.refetch()} colors={[colors.saffron]} />}
      >
        <View style={styles.topBar}>
          <Pressable accessibilityRole="link" onPress={() => router.navigate('/')}>
            <Text style={styles.backLink}>← Back to Home</Text>
          </Pressable>
          <ViewToggle
            value={viewMode}
            onChange={setViewMode}
            options={[
              { value: 'matrix', label: 'Matrix Grid' },
              { value: 'table', label: 'Columns Table' },
            ]}
          />
        </View>

        <View style={styles.header}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Kicker style={{ marginBottom: 0 }}>Institutional Catalogue</Kicker>
            <Badge kind="today">{`${classes.length} Published Schedules`}</Badge>
          </View>
          <Text style={styles.h1} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
            GRIET Timetables
          </Text>
          <Text style={styles.weekday}>Official academic timetable matrix organized by Year, Branch, and Section.</Text>
          <TextInput
            testID="catalogue-search"
            value={branchQuery}
            onChangeText={setBranchQuery}
            placeholder="Search branch or sec..."
            placeholderTextColor="#9c9483"
            style={styles.search}
            accessibilityLabel="Filter timetable options"
            autoCorrect={false}
            autoCapitalize="none"
            clearButtonMode="while-editing"
          />
        </View>

        <YearTabs
          style={{ marginTop: 20 }}
          value={yearFilter}
          onChange={setYearFilter}
          right={
            <Text style={styles.matchCount} testID="match-count">
              Showing <Text style={{ color: colors.saffronDark, fontWeight: weights.heavy }}>{filteredClasses.length}</Text> of {classes.length} classes
            </Text>
          }
        />

        {error ? <Alert type="error">{error}</Alert> : null}

        {loading ? (
          <ScheduleState variant="loading" message="Loading institutional timetable matrix…" />
        ) : filteredClasses.length === 0 ? (
          <ScheduleState icon="📅" kicker="No matches found" title="No timetables found for the selected filter." message='Try clearing your branch search query or selecting "All Years".'>
            <Button
              title="Reset Filters"
              onPress={() => {
                setYearFilter('ALL');
                setBranchQuery('');
              }}
            />
          </ScheduleState>
        ) : viewMode === 'matrix' ? (
          <View style={styles.matrix}>
            <View style={styles.matrixHead}>
              <Text style={styles.matrixHeadText}>Year of Study · Academic Branches & Sections (Tap a branch to view sections)</Text>
            </View>
            {[1, 2, 3, 4]
              .filter((y) => yearFilter === 'ALL' || String(y) === String(yearFilter))
              .map((yearNum) => {
                const branches = Object.keys(matrixData[yearNum] || {});
                if (branches.length === 0) {
                  return (
                    <View key={yearNum} style={styles.yearRow}>
                      <View style={styles.yearCell}>
                        <Text style={styles.yearNum}>Year {yearNum}</Text>
                      </View>
                      <Text style={styles.emptyCell}>No classes scheduled for Year {yearNum}</Text>
                    </View>
                  );
                }
                const totalSections = branches.reduce((s, b) => s + (matrixData[yearNum][b]?.length || 0), 0);
                const activeBranch = expandedBranches[yearNum];
                const isExpanded = Boolean(activeBranch && matrixData[yearNum][activeBranch]);
                return (
                  <View key={yearNum} style={[styles.yearRow, isExpanded && { backgroundColor: '#fdfaf3' }]}>
                    <View style={styles.yearCell}>
                      <Text style={styles.yearNum}>Year {yearNum}</Text>
                      <Text style={styles.yearRoman}>{ROMAN[yearNum]}</Text>
                      <Text style={styles.yearStat}>
                        {branches.length} {branches.length === 1 ? 'branch' : 'branches'} · {totalSections} {totalSections === 1 ? 'sec' : 'secs'}
                      </Text>
                    </View>
                    <View style={styles.branchCell}>
                      <View style={styles.pills}>
                        {branches.map((b) => {
                          const on = activeBranch === b;
                          return (
                            <Pressable
                              key={b}
                              testID={`branch-${yearNum}-${b}`}
                              accessibilityRole="button"
                              accessibilityState={{ expanded: on }}
                              onPress={() => toggleBranch(yearNum, b)}
                              style={[styles.pill, on && styles.pillOn]}
                            >
                              <Text style={[styles.pillCode, on && { color: colors.white }]}>{b}</Text>
                              <Text style={[styles.pillCount, on && { color: '#f7ca88' }]}>:{matrixData[yearNum][b].length}</Text>
                              <Text style={[styles.chev, on && { color: colors.white }]}>{on ? '▲' : '▼'}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                      <Text style={styles.hint}>
                        {activeBranch ? (
                          <>
                            Showing <Text style={{ color: colors.saffronDark, fontStyle: 'normal', fontWeight: weights.bold }}>{activeBranch}</Text> sections below
                          </>
                        ) : (
                          'Tap any branch to view sections'
                        )}
                      </Text>
                    </View>
                    {isExpanded ? (
                      <View style={styles.drawer}>
                        <View style={styles.drawerBar}>
                          <View style={{ flex: 1, gap: 6 }}>
                            <View style={styles.deckPill}>
                              <Text style={styles.deckPillText}>🗂️ {activeBranch} Dept</Text>
                            </View>
                            <Text style={styles.drawerTitle}>
                              Year {yearNum} · {activeBranch} Department ({matrixData[yearNum][activeBranch].length}{' '}
                              {matrixData[yearNum][activeBranch].length === 1 ? 'Section' : 'Sections'})
                            </Text>
                            <Text style={styles.instruction}>Select a section card to open its timetable</Text>
                          </View>
                          <Pressable accessibilityRole="button" onPress={() => toggleBranch(yearNum, activeBranch)} style={styles.closeBtn}>
                            <Text style={styles.closeText}>Close ✕</Text>
                          </Pressable>
                        </View>
                        <View style={styles.deck}>
                          {matrixData[yearNum][activeBranch].map((cls, idx) => {
                            const theoryRoom = formatDefaultTheoryRoom(cls.metadata?.classroom?.theory);
                            const rot = [-4, -2, 0, 2, 4, -3, 3][idx % 7];
                            return (
                              <Animated.View key={cls.id} entering={FadeInDown.delay(idx * 55).springify()} style={[styles.cardWrap, { transform: [{ rotate: `${rot * 0.25}deg` }] }]}>
                                <Pressable testID={`section-card-${cls.id}`} accessibilityRole="link" accessibilityLabel={`View ${cls.label} Timetable`} onPress={() => openClass(cls.id)} style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}>
                                  <View style={styles.cardTop}>
                                    <Text style={styles.sectionTag}>Section {cls.section}</Text>
                                    <Text style={styles.cardNum}>#{idx + 1}</Text>
                                  </View>
                                  <Text style={styles.classLabel}>{cls.label}</Text>
                                  <View style={[styles.roomBadge, !theoryRoom && styles.roomTba]}>
                                    <Text style={[styles.roomText, !theoryRoom && { color: '#6a7382' }]}>{theoryRoom || 'Room TBA'}</Text>
                                  </View>
                                  <Text style={styles.term}>{cls.semester || cls.academicYear || 'Academic Year'}</Text>
                                  <View style={styles.cardFooter}>
                                    <Text style={styles.action}>View timetable</Text>
                                    <Text style={styles.action}>→</Text>
                                  </View>
                                </Pressable>
                              </Animated.View>
                            );
                          })}
                        </View>
                      </View>
                    ) : null}
                  </View>
                );
              })}
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {filteredClasses.map((cls) => (
              <View key={cls.id} style={styles.tableRow}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                  <View style={styles.yearBadge}>
                    <Text style={styles.yearBadgeText}>Year {cls.year}</Text>
                  </View>
                  <Text style={styles.branchText}>{cls.branch}</Text>
                  <View style={styles.sectionBadge}>
                    <Text style={styles.sectionBadgeText}>Section {cls.section}</Text>
                  </View>
                </View>
                <Text style={styles.term}>{cls.semester || cls.academicYear || 'Current Academic Year'}</Text>
                <Text style={styles.roomLine}>{formatDefaultTheoryRoom(cls.metadata?.classroom?.theory, 'Theory Hall')}</Text>
                <Button mini title="View Timetable →" onPress={() => openClass(cls.id)} style={{ alignSelf: 'flex-end' }} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingTop: 27, paddingHorizontal: 12, paddingBottom: 56 },
  topBar: { gap: 14, marginBottom: 20 },
  backLink: { color: colors.saffronDark, fontSize: 13.3, fontWeight: weights.heavy },
  header: { backgroundColor: colors.stickyHeaderBg, paddingTop: 16, paddingBottom: 22, borderBottomWidth: 2, borderBottomColor: colors.ink, gap: 8 },
  h1: { color: colors.ink, fontFamily: fonts.display, fontSize: 40, fontWeight: weights.bold, letterSpacing: -2.4, lineHeight: 42 },
  weekday: { color: colors.muted, fontSize: 16, fontWeight: weights.semibold, lineHeight: 22 },
  search: { marginTop: 8, minHeight: 46, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.inputBorder, backgroundColor: colors.inputBg, color: colors.ink, fontSize: 15 },
  matchCount: { color: colors.muted, fontSize: 12.8 },
  matrix: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paperLight, ...shadows.medium, marginRight: 4 },
  matrixHead: { backgroundColor: colors.ink, paddingVertical: 13, paddingHorizontal: 16 },
  matrixHeadText: { color: colors.white, fontSize: 13.1, fontWeight: weights.heavy, letterSpacing: 0.5 },
  yearRow: { borderBottomWidth: 1, borderBottomColor: colors.line },
  yearCell: { flexDirection: 'row', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', paddingVertical: 12, paddingHorizontal: 16, backgroundColor: '#f1ebd9', borderLeftWidth: 3, borderLeftColor: colors.ink },
  yearNum: { color: colors.ink, fontFamily: fonts.display, fontSize: 19.2, fontWeight: weights.heavy },
  yearRoman: { color: colors.saffronDark, fontSize: 12.8, fontWeight: weights.heavy },
  yearStat: { color: '#727a87', fontSize: 11.5, fontWeight: weights.bold, letterSpacing: 0.5 },
  emptyCell: { padding: 16, color: colors.muted, fontStyle: 'italic' },
  branchCell: { padding: 14, gap: 10 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 7, paddingHorizontal: 13, backgroundColor: colors.white, borderWidth: 1.5, borderColor: '#cfc4b0', borderRadius: 4, boxShadow: '2px 2px 0px 0px #e4dcce' },
  pillOn: { backgroundColor: colors.ink, borderColor: colors.ink, boxShadow: `3px 3px 0px 0px ${colors.saffron}` },
  pillCode: { color: colors.ink, fontFamily: fonts.display, fontSize: 16.3, fontWeight: weights.heavy },
  pillCount: { color: colors.saffron, fontSize: 15.2, fontWeight: '900' },
  chev: { color: colors.muted, fontSize: 10, marginLeft: 2 },
  hint: { color: '#7b8391', fontSize: 12.5, fontStyle: 'italic' },
  drawer: { paddingTop: 20, paddingHorizontal: 14, paddingBottom: 26, borderTopWidth: 1.5, borderStyle: 'dashed', borderTopColor: '#cbbfa9', borderBottomWidth: 1.5, borderBottomColor: colors.ink, experimental_backgroundImage: 'linear-gradient(180deg, #f4eee2 0%, #fdfbf7 100%)' },
  drawerBar: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 18, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#e0d6c3' },
  deckPill: { alignSelf: 'flex-start', paddingVertical: 3, paddingHorizontal: 9, backgroundColor: colors.ink },
  deckPillText: { color: colors.white, fontSize: 12, fontWeight: weights.heavy, letterSpacing: 0.5 },
  drawerTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 18.4, fontWeight: weights.heavy },
  instruction: { color: '#6a7382', fontSize: 12.8 },
  closeBtn: { paddingVertical: 6, paddingHorizontal: 12, borderWidth: 1, borderColor: '#bfb29c' },
  closeText: { color: colors.ink, fontSize: 12.5, fontWeight: weights.heavy },
  deck: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  cardWrap: { width: '47%', flexGrow: 1 },
  card: { minHeight: 145, padding: 14, backgroundColor: colors.white, borderWidth: 1.5, borderColor: '#d4cbb8', borderTopWidth: 4, borderTopColor: colors.saffron, borderRadius: 4, gap: 6, boxShadow: `3px 3px 0px 0px #e0d7c7` },
  cardPressed: { borderColor: colors.saffron, borderTopColor: colors.saffronDark, boxShadow: `4px 5px 0px 0px ${colors.ink}` },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTag: { color: colors.ink, fontFamily: fonts.display, fontSize: 17.3, fontWeight: weights.heavy },
  cardNum: { color: '#8c95a3', fontSize: 10.9, fontWeight: weights.heavy },
  classLabel: { color: '#4b5463', fontSize: 12.8, fontWeight: weights.bold },
  roomBadge: { alignSelf: 'flex-start', paddingVertical: 2, paddingHorizontal: 7, backgroundColor: '#eaf1fb', borderWidth: 1, borderColor: '#c9daf8', borderRadius: 2 },
  roomTba: { backgroundColor: '#f1eddf', borderColor: '#dfd7c5' },
  roomText: { color: '#1a4f9c', fontSize: 11.5, fontWeight: weights.heavy },
  term: { color: '#7b8391', fontSize: 11.2 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 8, borderTopWidth: 1, borderTopColor: '#ede5d5' },
  action: { color: colors.saffronDark, fontSize: 12.5, fontWeight: weights.heavy },
  tableRow: { padding: 14, gap: 8, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, ...shadows.small, marginRight: 4 },
  yearBadge: { paddingVertical: 3, paddingHorizontal: 8, backgroundColor: colors.ink },
  yearBadgeText: { color: colors.white, fontSize: 12.2, fontWeight: weights.heavy },
  branchText: { color: colors.ink, fontWeight: weights.heavy, fontSize: 15 },
  sectionBadge: { paddingVertical: 3, paddingHorizontal: 8, backgroundColor: '#fdf0e6', borderWidth: 1, borderColor: '#f2bb9e' },
  sectionBadgeText: { color: '#b04416', fontSize: 12.5, fontWeight: weights.heavy },
  roomLine: { color: colors.ink, fontSize: 13, fontWeight: weights.semibold },
});
