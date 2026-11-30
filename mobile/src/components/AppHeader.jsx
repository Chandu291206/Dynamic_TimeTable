/**
 * Port of components/Navbar.jsx at the web's ≤768px layout: brand on the left, hamburger on the
 * right, menu drops down below the header (.nav-links.is-open) with the same links/labels and the
 * API status pill. Adds "Settings" (mobile-only screen).
 */
import { useQuery } from '@tanstack/react-query';
import { router, usePathname } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getApiHealth } from '../api/public';
import useAuth, { loginForRole } from '../lib/auth';
import { colors, fonts, shadows, weights } from '../theme';

function useApiStatus() {
  const q = useQuery({ queryKey: ['health'], queryFn: ({ signal }) => getApiHealth({ signal }), staleTime: 30000, retry: 0 });
  if (q.isPending) return { state: 'checking', label: 'API checking' };
  if (q.isError) return { state: 'error', label: 'API offline' };
  return q.data?.status === 'ok' ? { state: 'ready', label: 'API ready' } : { state: 'error', label: 'API response issue' };
}

export function BrandMark({ size = 1 }) {
  return (
    <View style={[styles.brandMark, { width: 29 * size, height: 34 * size }, shadows.brand]}>
      <Text style={[styles.brandMarkText, { fontSize: 12.2 * size }]}>TT</Text>
    </View>
  );
}

export default function AppHeader({ back }) {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const api = useApiStatus();
  // The menu belongs to the route it was opened on, so it closes itself on navigation.
  const [openFor, setOpenFor] = useState(null);
  const open = openFor === pathname;
  const setOpen = (value) => setOpenFor(typeof value === 'function' ? (value(open) ? pathname : null) : value ? pathname : null);

  const go = (href) => {
    setOpen(false);
    router.navigate(href);
  };

  const handleSignOut = async () => {
    setOpen(false);
    await logout();
    router.replace('/');
  };

  const links = [
    { href: '/', label: 'Home', match: (p) => p === '/' },
    { href: '/timetables', label: 'All Timetables', match: (p) => p === '/timetables' },
  ];
  if (user) {
    if (user.role === 'CR') links.push({ href: '/cr/dashboard', label: 'CR Dashboard', match: (p) => p.startsWith('/cr/') });
    if (user.role === 'FACULTY') links.push({ href: '/faculty/dashboard', label: 'Faculty Dashboard', match: (p) => p.startsWith('/faculty/') });
    if (user.role === 'ADMIN' || user.role === 'HOD')
      links.push({ href: '/admin', label: user.role === 'HOD' ? 'HOD Console' : 'Admin Console', match: (p) => p.startsWith('/admin') });
  } else {
    links.push({ href: '/cr-login', label: 'CR Login', match: (p) => p === '/cr-login' });
    links.push({ href: loginForRole('FACULTY'), label: 'Faculty Login', match: (p) => p === '/faculty-login' || p === '/admin-login' });
  }
  links.push({ href: '/settings', label: 'Settings', match: (p) => p === '/settings' });

  return (
    <View style={[styles.header, { paddingTop: insets.top }]}>
      <View style={styles.navWrap}>
        {back ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={back} hitSlop={10} style={styles.backBtn}>
            <Text style={styles.backText}>‹</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="link" accessibilityLabel="Timetable home" onPress={() => go('/')} style={styles.brand}>
          <BrandMark />
          <Text style={styles.brandText}>Timetable</Text>
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable
          testID="nav-menu-toggle"
          accessibilityRole="button"
          accessibilityLabel="Toggle navigation menu"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((v) => !v)}
          style={styles.toggle}
        >
          <View style={styles.line} />
          <View style={styles.line} />
          <View style={styles.line} />
        </Pressable>
      </View>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} accessibilityLabel="Close menu" />
        <View style={[styles.menu, { top: insets.top + 64 }]}>
          {links.map((l) => {
            const active = l.match(pathname);
            return (
              <Pressable key={l.href} accessibilityRole="link" onPress={() => go(l.href)} style={styles.menuItem}>
                <Text style={[styles.menuText, active && { color: colors.saffronDark }]}>{l.label}</Text>
              </Pressable>
            );
          })}
          {user ? (
            <Pressable testID="nav-sign-out" accessibilityRole="button" onPress={handleSignOut} style={styles.menuItem}>
              <Text style={[styles.menuText, styles.signOut]}>Sign out</Text>
            </Pressable>
          ) : null}
          <View style={styles.apiStatus} accessibilityRole="text">
            <View
              style={[
                styles.dot,
                api.state === 'ready' && { backgroundColor: colors.statusReady, boxShadow: '0px 0px 0px 4px rgba(58,138,105,0.13)' },
                api.state === 'error' && { backgroundColor: colors.danger },
              ]}
            />
            <Text style={styles.apiText}>{api.label}</Text>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { backgroundColor: colors.headerBg, borderBottomWidth: 1, borderBottomColor: colors.line },
  navWrap: { minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  backBtn: { width: 34, height: 40, alignItems: 'center', justifyContent: 'center', marginRight: 4 },
  backText: { fontSize: 30, lineHeight: 32, color: colors.saffronDark, fontWeight: weights.bold },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  brandMark: { backgroundColor: colors.saffron, alignItems: 'center', justifyContent: 'center' },
  brandMarkText: { color: colors.white, fontWeight: weights.heavy, letterSpacing: -0.7 },
  brandText: { color: colors.ink, fontFamily: fonts.display, fontSize: 22.7, fontWeight: weights.bold },
  toggle: { borderWidth: 1, borderColor: colors.line, paddingVertical: 7, paddingHorizontal: 9, gap: 5 },
  line: { width: 20, height: 2, backgroundColor: colors.ink },
  menu: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: colors.paperLight,
    borderBottomWidth: 2,
    borderBottomColor: colors.ink,
    paddingVertical: 20,
    paddingHorizontal: 28,
    gap: 6,
    boxShadow: '0px 8px 16px 0px rgba(0,0,0,0.08)',
  },
  menuItem: { paddingVertical: 8 },
  menuText: { color: colors.navLink, fontSize: 15, fontWeight: weights.bold },
  signOut: { color: colors.ink, fontWeight: weights.semibold },
  apiStatus: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.statusChecking },
  apiText: { color: colors.muted, fontSize: 11.7, fontWeight: weights.bold, letterSpacing: 0.5, textTransform: 'uppercase' },
});
