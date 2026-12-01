/* global jest */
// Native module mocks for unit tests.
require('@react-native-async-storage/async-storage/jest/async-storage-mock');
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const secureStore = {};
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k) => secureStore[k] ?? null),
  setItemAsync: jest.fn(async (k, v) => {
    secureStore[k] = v;
  }),
  deleteItemAsync: jest.fn(async (k) => {
    delete secureStore[k];
  }),
}));

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()),
  fetch: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
}));

// Minimal Reanimated mock: the app only uses Animated.View, shared values and entering/exiting presets.
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const preset = new Proxy({}, { get: () => () => preset });
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (c) => c },
    View,
    useSharedValue: (v) => ({ value: v }),
    useAnimatedStyle: (fn) => fn(),
    withTiming: (v) => v,
    withRepeat: (v) => v,
    withSpring: (v) => v,
    FadeInDown: preset,
    FadeOutRight: preset,
    SlideInRight: preset,
  };
});
jest.mock('react-native-worklets', () => ({}));

jest.mock('expo-router', () => {
  const router = { push: jest.fn(), replace: jest.fn(), navigate: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => false), setParams: jest.fn() };
  const React = require('react');
  return {
    router,
    useRouter: () => router,
    useLocalSearchParams: jest.fn(() => ({})),
    usePathname: jest.fn(() => '/'),
    Redirect: ({ href }) => React.createElement(require('react-native').Text, { testID: 'redirect' }, String(href)),
    Link: ({ children }) => children,
    Stack: () => null,
    Slot: () => null,
    useIsFocused: () => true,
  };
});
