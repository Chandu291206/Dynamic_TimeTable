/**
 * Mirror of frontend/src/api/client.js for React Native.
 *
 * Differences from the web client:
 *  - The JWT lives in expo-secure-store (key `tt_auth_token`) with an in-memory copy for synchronous reads.
 *  - Base URL comes from EXPO_PUBLIC_API_URL (defaults to the Android emulator's host loopback).
 *    It includes the `/api` suffix, so the web-style `/api/...` paths used across the api modules are
 *    re-rooted onto it.
 *  - A 401 on a request that carried a token clears the session and fires the registered handler
 *    (the AuthProvider navigates to the login screen).
 *  - No cookies; Bearer header only.
 */
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'tt_auth_token';
const DEFAULT_API_URL = 'http://10.0.2.2:5000/api';
// 45 s: free-tier hosts (e.g. Render) can take ~25 s to wake from sleep on the first request.
const REQUEST_TIMEOUT_MS = 45000;
/** For long server jobs (faculty sync/scrape, uploads, publish): pass { timeoutMs: LONG_REQUEST_MS }. */
export const LONG_REQUEST_MS = 15 * 60 * 1000;

export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL).replace(/\/+$/, '');

let memoryToken = null;
let unauthorizedHandler = null;

export function apiUrl(path = '') {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  // Web paths are "/api/..."; the base already ends with "/api".
  const rest = normalized.replace(/^\/api(?=\/|$)/, '');
  return `${API_BASE_URL}${rest}`;
}

export function getAuthToken() {
  return memoryToken;
}

/** Load the persisted token into memory. Call once at startup before rendering guarded screens. */
export async function loadAuthToken() {
  try {
    memoryToken = (await SecureStore.getItemAsync(TOKEN_KEY)) || null;
  } catch {
    memoryToken = null;
  }
  return memoryToken;
}

export async function setAuthToken(token) {
  memoryToken = token || null;
  if (token) {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  } else {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }
}

export async function clearAuthToken() {
  memoryToken = null;
  try {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    // ignore
  }
}

/** Register a callback for expired/invalid sessions (401 on an authenticated request). */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

function withTimeout(signal, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener('abort', () => controller.abort(signal.reason), { once: true });
  }
  return { signal: controller.signal, done: () => clearTimeout(timer) };
}

async function request(path, options = {}) {
  const { method = 'GET', body, headers = {}, signal, timeoutMs } = options;
  const token = getAuthToken();
  const reqHeaders = { Accept: 'application/json', ...headers };

  if (token) {
    reqHeaders.Authorization = `Bearer ${token}`;
  }

  let formattedBody = body;
  if (body !== undefined && !(body instanceof FormData)) {
    reqHeaders['Content-Type'] = 'application/json';
    formattedBody = JSON.stringify(body);
  }

  const url = apiUrl(path);
  const timeout = withTimeout(signal, timeoutMs);
  let response;
  try {
    response = await fetch(url, { method, headers: reqHeaders, body: formattedBody, signal: timeout.signal });
  } catch (cause) {
    timeout.done();
    if (signal?.aborted) throw cause;
    const error = new Error('Network request failed. Check your connection and try again.');
    error.isNetworkError = true;
    error.cause = cause;
    throw error;
  }
  timeout.done();

  let data = null;
  try {
    const text = await response.text();
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message = data?.error?.message || `Request failed (${response.status})`;
    const error = new Error(message);
    error.status = response.status;
    error.code = data?.error?.code;
    error.fields = data?.error?.fields;
    error.clashes = data?.error?.clashes;
    error.data = data;

    if (response.status === 401 && token) {
      await clearAuthToken();
      if (unauthorizedHandler) unauthorizedHandler(error);
    }
    throw error;
  }

  return data;
}

export const apiGet = (path, options) => request(path, { ...options, method: 'GET' });
export const apiPost = (path, body, options) => request(path, { ...options, method: 'POST', body });
export const apiPut = (path, body, options) => request(path, { ...options, method: 'PUT', body });
export const apiDelete = (path, options) => request(path, { ...options, method: 'DELETE' });
