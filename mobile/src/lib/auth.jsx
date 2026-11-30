/**
 * Auth context — replaces frontend/src/hooks/useAuth.js (which re-fetches /me in every component).
 * One provider holds the session for the whole app:
 *  - boot: load JWT from SecureStore → GET /auth/me. Offline: fall back to the last known user so
 *    the faculty schedule still opens without a network.
 *  - 401 on any authenticated request → session cleared, cache wiped, user sent to the login screen.
 *  - logout → POST /auth/logout, SecureStore + React Query cache cleared.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getMe, login as apiLogin, logout as apiLogout } from '../api/auth';
import { clearAuthToken, loadAuthToken, setUnauthorizedHandler } from '../api/client';
import { clearQueryCache } from './queryClient';

const USER_KEY = 'tt_auth_user';
const AuthContext = createContext(null);
const sessionListeners = new Set();

/** Subscribe to login/logout (used by push registration & reminders). */
export function onSessionChange(fn) {
  sessionListeners.add(fn);
  return () => sessionListeners.delete(fn);
}

export function homeForRole(role) {
  if (role === 'ADMIN' || role === 'HOD') return '/admin';
  if (role === 'FACULTY') return '/faculty/dashboard';
  if (role === 'CR') return '/cr/dashboard';
  return '/';
}

export function loginForRole(role) {
  if (role === 'CR') return '/cr-login';
  if (role === 'FACULTY') return '/faculty-login';
  return '/admin-login';
}

async function persistUser(user) {
  try {
    if (user) await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
    else await AsyncStorage.removeItem(USER_KEY);
  } catch {
    // ignore
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const applyUser = useCallback((next) => {
    setUser(next);
    persistUser(next);
    sessionListeners.forEach((fn) => fn(next));
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = await loadAuthToken();
      if (!token) {
        if (!cancelled) setLoading(false);
        return;
      }
      try {
        const me = await getMe();
        if (!cancelled) applyUser(me || null);
      } catch (err) {
        if (err?.isNetworkError) {
          // Offline start: trust the cached user until the server can be reached.
          try {
            const raw = await AsyncStorage.getItem(USER_KEY);
            if (!cancelled && raw) setUser(JSON.parse(raw));
          } catch {
            // ignore
          }
        } else if (!cancelled) {
          await clearAuthToken();
          applyUser(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyUser]);

  useEffect(() => {
    setUnauthorizedHandler(async () => {
      const role = user?.role;
      applyUser(null);
      await clearQueryCache();
      router.replace(loginForRole(role));
    });
    return () => setUnauthorizedHandler(null);
  }, [user, applyUser]);

  const login = useCallback(
    async (username, password) => {
      const session = await apiLogin(username, password);
      applyUser(session.user);
      return session;
    },
    [applyUser]
  );

  const logout = useCallback(async () => {
    await apiLogout();
    await clearQueryCache();
    applyUser(null);
  }, [applyUser]);

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      logout,
      isAuthenticated: Boolean(user),
      isCR: user?.role === 'CR',
      isAdmin: user?.role === 'ADMIN',
      isAdminOrHod: user?.role === 'ADMIN' || user?.role === 'HOD',
      isFaculty: user?.role === 'FACULTY',
    }),
    [user, loading, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
