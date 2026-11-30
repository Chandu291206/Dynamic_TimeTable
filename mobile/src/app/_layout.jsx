import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AppHeader from '../components/AppHeader';
import ErrorBoundary from '../components/ErrorBoundary';
import OfflineBanner from '../components/OfflineBanner';
import { ToastProvider } from '../components/Toast';
import { AuthProvider } from '../lib/auth';
import AppServices from '../lib/AppServices';
import { persistOptions, queryClient } from '../lib/queryClient';
import { colors } from '../theme';
import { loadDefaultClassId } from '../utils/defaultClass';
import { loadSettings } from '../utils/settings';

SplashScreen.preventAutoHideAsync().catch(() => {});

function header({ navigation, back }) {
  return (
    <>
      <AppHeader back={back ? () => (router.canGoBack() ? navigation.goBack() : router.replace('/')) : undefined} />
      <OfflineBanner />
    </>
  );
}

export default function RootLayout() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    Promise.all([loadDefaultClassId(), loadSettings()]).finally(() => {
      setReady(true);
      SplashScreen.hideAsync().catch(() => {});
    });
  }, []);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
          <AuthProvider>
            <ToastProvider>
              <StatusBar style="dark" />
              <ErrorBoundary>
                <AppServices />
                <Stack
                  screenOptions={{
                    header,
                    contentStyle: { backgroundColor: colors.paper },
                    animation: 'slide_from_right',
                  }}
                />
              </ErrorBoundary>
            </ToastProvider>
          </AuthProvider>
        </PersistQueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
