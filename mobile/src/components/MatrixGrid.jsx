/**
 * Generic frozen-pane matrix used by the weekly class timetable, the faculty weekly schedule and the
 * timetable designer. Mon–Sat rows × period columns:
 *  - the day column is pinned on the left,
 *  - the period header row scrolls horizontally in lock-step with the body,
 *  - cells can span several columns (labs).
 *
 * Props:
 *  periods:   [{ key, label, time, sub?, isLunch?, width? }]
 *  rows:      [{ key, dayName, date?, isToday?, cells: [{ key, startIndex, span, render(width) }] }]
 *  initialColumn: column index to scroll to on mount (e.g. the current period)
 */
import { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, shadows, weights } from '../theme';
import { Badge } from './ui';

export const DAY_COL = 100;
export const PERIOD_COL = 136;
export const LUNCH_COL = 64;
export const ROW_H = 92;

export const columnWidth = (p) => p.width ?? (p.isLunch ? LUNCH_COL : PERIOD_COL);

/**
 * Builds the matrix as two separately placeable parts sharing horizontal scroll:
 *  { header, body } — so a screen can make `header` a sticky child of its vertical ScrollView
 * (period header fixed while scrolling the week). <MatrixGrid> renders both together.
 */
export function useMatrixParts({ periods, rows, initialColumn = -1, cornerLabel = 'DAY', testID, rowHeight = ROW_H }) {
  const headerRef = useRef(null);
  const bodyRef = useRef(null);
  const widths = periods.map(columnWidth);
  const totalWidth = widths.reduce((a, b) => a + b, 0);

  useEffect(() => {
    if (initialColumn > 0) {
      const x = Math.max(0, widths.slice(0, initialColumn).reduce((a, b) => a + b, 0) - 24);
      const t = setTimeout(() => {
        bodyRef.current?.scrollTo({ x, animated: false });
        headerRef.current?.scrollTo({ x, animated: false });
      }, 50);
      return () => clearTimeout(t);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialColumn, periods.length]);

  const spanWidth = (startIndex, span) => widths.slice(startIndex, startIndex + span).reduce((a, b) => a + b, 0);

  const header = (
    <View style={styles.headerRow} testID={testID ? `${testID}-header` : undefined}>
      <View style={[styles.corner, { width: DAY_COL }]}>
        <Text style={styles.cornerText}>{cornerLabel}</Text>
      </View>
      <ScrollView ref={headerRef} horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', width: totalWidth }}>
          {periods.map((p, i) => (
            <View key={p.key ?? i} style={[styles.th, { width: widths[i] }, p.isLunch && styles.thLunch]}>
              <Text style={[styles.thLabel, p.isLunch && { color: '#ffc27d' }]} numberOfLines={1}>
                {p.label}
              </Text>
              <Text style={styles.thTime} numberOfLines={1}>
                {p.time}
              </Text>
              {p.sub ? <Text style={styles.thSub}>{p.sub}</Text> : null}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );

  const body = (
    <View style={{ flexDirection: 'row' }} testID={testID}>
      <View style={{ width: DAY_COL }}>
        {rows.map((r) => (
          <View key={r.key} style={[styles.dayCell, { height: rowHeight }, r.isToday && styles.dayCellToday]}>
            <Text style={styles.dayName} numberOfLines={1} adjustsFontSizeToFit>
              {r.dayName}
            </Text>
            {r.date ? <Text style={styles.dayDate}>{r.date}</Text> : null}
            {r.isToday ? <Badge kind="today" style={{ marginTop: 3 }}>Today</Badge> : null}
          </View>
        ))}
      </View>
      <ScrollView
        ref={bodyRef}
        horizontal
        showsHorizontalScrollIndicator
        scrollEventThrottle={16}
        onScroll={(e) => headerRef.current?.scrollTo({ x: e.nativeEvent.contentOffset.x, animated: false })}
      >
        <View style={{ width: totalWidth }}>
          {rows.map((r, ri) => (
            <View key={r.key} style={[styles.row, { height: rowHeight }, ri % 2 === 1 && { backgroundColor: '#faf6ed' }, r.isToday && styles.rowToday]}>
              {r.cells.map((c) => (
                <View key={c.key} style={{ width: spanWidth(c.startIndex, c.span), height: rowHeight }}>
                  {c.render(spanWidth(c.startIndex, c.span))}
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );

  return { header, body };
}

/** Header + body as one framed block (non-sticky usage). */
export default function MatrixGrid(props) {
  const { header, body } = useMatrixParts(props);
  return (
    <View style={styles.wrap}>
      {header}
      {body}
    </View>
  );
}

/** Frames for split usage: header (sticky) and body placed separately. */
export const matrixFrames = StyleSheet.create({
  header: { borderWidth: 2, borderBottomWidth: 0, borderColor: colors.ink, marginRight: 6 },
  body: { backgroundColor: colors.paperLight, borderWidth: 2, borderTopWidth: 0, borderColor: colors.ink, ...shadows.card, marginRight: 6 },
});

/* Shared cell styles (.matrix-td-*) */
export const cellStyles = StyleSheet.create({
  td: { flex: 1, borderWidth: 0.5, borderColor: '#dcd3bf' },
  lunch: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f0e7d5',
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#c0b39d',
  },
  lunchLabel: { color: '#7b6e59', fontFamily: fonts.display, fontWeight: weights.heavy, letterSpacing: 1.8, fontSize: 12, transform: [{ rotate: '-90deg' }], width: 80, textAlign: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.01)', borderWidth: 0.5, borderColor: '#dcd3bf' },
  emptyDash: { color: '#b0a693', fontSize: 17.6 },
  slotRow: { flex: 1, flexDirection: 'row', alignItems: 'stretch' },
  avatarWrap: { width: 56, backgroundColor: colors.avatarCellBg, borderRightWidth: 1, borderRightColor: '#dcd3bf' },
  beside: { flex: 1, justifyContent: 'center', paddingVertical: 5, paddingHorizontal: 8, gap: 3, overflow: 'hidden' },
  subject: { color: colors.ink, fontFamily: fonts.display, fontSize: 14.5, fontWeight: weights.heavy, lineHeight: 16.5, letterSpacing: -0.3 },
  faculty: { color: '#555d69', fontSize: 11.2, fontWeight: weights.bold, lineHeight: 13 },
  meta: { color: '#7a7064', fontSize: 10.5, fontWeight: weights.semibold },
  override: { borderTopWidth: 2, borderTopColor: colors.overrideBorder, experimental_backgroundImage: 'linear-gradient(135deg, #fdf4ea 0%, #fffbf6 100%)' },
  current: { boxShadow: `inset 0px 0px 0px 2px ${colors.saffron}`, backgroundColor: '#fffdf7' },
  pressed: { backgroundColor: '#ffffff', boxShadow: `inset 0px 0px 0px 2px ${colors.saffron}` },
});

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.paperLight, borderWidth: 2, borderColor: colors.ink, ...shadows.card, marginRight: 6 },
  headerRow: { flexDirection: 'row', backgroundColor: colors.ink },
  corner: { backgroundColor: '#0f1c34', alignItems: 'center', justifyContent: 'center', borderRightWidth: 2, borderRightColor: colors.ink },
  cornerText: { color: colors.white, fontSize: 12.8, fontWeight: weights.heavy, letterSpacing: 0.6 },
  th: { paddingVertical: 7, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: '#28374d', backgroundColor: colors.ink },
  thLunch: { backgroundColor: '#20314f' },
  thLabel: { color: '#9cb3d5', fontSize: 9.9, fontWeight: weights.bold, letterSpacing: 0.7, textTransform: 'uppercase', marginBottom: 2 },
  thTime: { color: colors.white, fontFamily: fonts.display, fontSize: 11.5, fontWeight: weights.heavy },
  thSub: { color: '#ffc27d', fontSize: 9.9, textTransform: 'uppercase', marginTop: 2 },
  dayCell: {
    justifyContent: 'center',
    paddingHorizontal: 9,
    backgroundColor: '#f1ebd9',
    borderRightWidth: 2,
    borderRightColor: colors.ink,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: 2,
  },
  dayCellToday: { backgroundColor: '#faebd7', borderLeftWidth: 3, borderLeftColor: colors.saffron },
  dayName: { color: colors.ink, fontFamily: fonts.display, fontSize: 14, fontWeight: weights.heavy, letterSpacing: -0.3 },
  dayDate: { color: colors.muted, fontSize: 11.5, fontWeight: weights.bold },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line },
  rowToday: { backgroundColor: '#fff8eb' },
});
