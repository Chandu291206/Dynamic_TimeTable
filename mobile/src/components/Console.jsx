/**
 * Shared console building blocks — .admin-dashboard-header, .admin-assigned-tag, .admin-nav-tabs,
 * .admin-section-header, .admin-card, .admin-empty-card, and the mobile replacement for .admin-table
 * rows (cards with label/value lines and action buttons).
 */
import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, shadows, weights } from '../theme';
import { Kicker, TextButton } from './ui';

export function ConsoleHeader({ kicker, admin = true, title, tag, children, live }) {
  return (
    <View style={styles.header}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {live ? <View style={styles.liveDot} /> : null}
        <Kicker admin={admin} style={{ marginBottom: 0 }}>
          {kicker}
        </Kicker>
      </View>
      <Text style={styles.h1} accessibilityRole="header">
        {title}
      </Text>
      {tag ? <View style={styles.tag}>{tag}</View> : null}
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

export function TagText({ children, bold }) {
  return <Text style={bold ? styles.tagBold : styles.tagText}>{children}</Text>;
}

export function NavTabs({ tabs, value, onChange, testIDPrefix = 'tab' }) {
  const scrollRef = useRef(null);
  const positions = useRef({});
  // Keep the active tab visible (e.g. after a deep link to /admin?tab=logs).
  useEffect(() => {
    const t = setTimeout(() => {
      const x = positions.current[value];
      if (x !== undefined) scrollRef.current?.scrollTo({ x: Math.max(0, x - 24), animated: true });
    }, 50);
    return () => clearTimeout(t);
  }, [value]);
  return (
    <View style={styles.tabsWrap}>
      <ScrollView ref={scrollRef} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
        {tabs.map((tab) => {
          const active = tab.id === value;
          return (
            <Pressable
              key={tab.id}
              testID={`${testIDPrefix}-${tab.id}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => onChange(tab.id)}
              onLayout={(e) => {
                positions.current[tab.id] = e.nativeEvent.layout.x;
                if (active) scrollRef.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 24), animated: false });
              }}
              style={[styles.tab, active && styles.tabActive]}
            >
              {tab.icon ? <Text style={styles.tabIcon}>{tab.icon}</Text> : null}
              <Text style={[styles.tabText, active && { color: colors.ink }]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export function SectionHeader({ title, subtitle, children }) {
  return (
    <View style={{ gap: 6, marginBottom: 18 }}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      {children ? <View style={{ gap: 10, marginTop: 10 }}>{children}</View> : null}
    </View>
  );
}

export function AdminCard({ title, right, children, style }) {
  return (
    <View style={[styles.card, style]}>
      {title || right ? (
        <View style={styles.cardHeader}>
          {title ? <Text style={styles.cardTitle}>{title}</Text> : <View />}
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function EmptyCard({ title, message }) {
  return (
    <View style={styles.empty}>
      {title ? <Text style={styles.emptyTitle}>{title}</Text> : null}
      {message ? <Text style={styles.emptyText}>{message}</Text> : null}
    </View>
  );
}

/** One table row as a card: optional leading element, title line, label/value lines, actions. */
export function RowCard({ leading, title, subtitle, lines = [], actions = [], children, testID, accent }) {
  return (
    <View style={[styles.row, accent && { borderLeftWidth: 4, borderLeftColor: accent }]} testID={testID}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        {leading}
        <View style={{ flex: 1, gap: 3 }}>
          {typeof title === 'string' ? <Text style={styles.rowTitle}>{title}</Text> : title}
          {subtitle ? <Text style={styles.rowSub}>{subtitle}</Text> : null}
          {lines.filter(Boolean).map(([label, value], i) => (
            <Text key={i} style={styles.rowLine}>
              <Text style={styles.rowLabel}>{label}: </Text>
              {value}
            </Text>
          ))}
          {children}
        </View>
      </View>
      {actions.length > 0 ? (
        <View style={styles.rowActions}>
          {actions.filter(Boolean).map((a) => (
            <TextButton key={a.label} title={a.label} danger={a.danger} onPress={a.onPress} disabled={a.disabled} testID={a.testID} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export const consoleStyles = StyleSheet.create({
  page: { paddingTop: 32, paddingHorizontal: 14, paddingBottom: 64 },
});

const styles = StyleSheet.create({
  header: { paddingBottom: 28, borderBottomWidth: 2, borderBottomColor: colors.ink, marginBottom: 28, gap: 8 },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.liveDot, boxShadow: '0px 0px 0px 4px rgba(16,185,129,0.25)' },
  h1: { color: colors.ink, fontFamily: fonts.display, fontSize: 38.4, fontWeight: weights.bold, letterSpacing: -2.3, lineHeight: 39 },
  tag: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'flex-start', alignItems: 'center', gap: 10, paddingVertical: 6, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paperLight },
  tagText: { color: '#4a5463', fontSize: 13.6 },
  tagBold: { color: colors.ink, fontSize: 13.6, fontWeight: weights.bold },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  tabsWrap: { borderBottomWidth: 1, borderBottomColor: colors.line, marginBottom: 26 },
  tabs: { gap: 6 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1, borderColor: 'transparent', borderBottomWidth: 0 },
  tabActive: { backgroundColor: colors.paperLight, borderColor: colors.panelBorder, borderTopWidth: 3, borderTopColor: colors.indigo },
  tabIcon: { fontSize: 16.8 },
  tabText: { color: '#525c6d', fontSize: 14.7, fontWeight: weights.bold },
  sectionTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 28, fontWeight: weights.bold, letterSpacing: -1.1, lineHeight: 30 },
  sectionSubtitle: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  card: { padding: 18, borderWidth: 1, borderColor: colors.panelBorder, backgroundColor: colors.paperLight, ...shadows.medium, marginRight: 4, marginBottom: 20 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingBottom: 14, marginBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.line },
  cardTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 20, fontWeight: weights.bold, flexShrink: 1 },
  empty: { alignItems: 'center', paddingVertical: 40, paddingHorizontal: 20, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.panelBorder, backgroundColor: colors.paperLight },
  emptyTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 20, fontWeight: weights.bold, marginBottom: 8, textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  row: { padding: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, gap: 10, marginBottom: 10 },
  rowTitle: { color: colors.ink, fontSize: 15.5, fontWeight: weights.heavy },
  rowSub: { color: colors.muted, fontSize: 13 },
  rowLine: { color: colors.ink, fontSize: 13.4 },
  rowLabel: { color: colors.dtLabel, fontWeight: weights.bold },
  rowActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 18, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#efe8da' },
});
