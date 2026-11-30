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
