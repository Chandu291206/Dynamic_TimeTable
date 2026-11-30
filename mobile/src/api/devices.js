// New (mobile-only) endpoints for push notification device registration.
import { apiDelete, apiPost } from './client.js'

/**
 * Register (or refresh) this device's Expo push token.
 * @param {{ token: string, platform: 'android'|'ios', classId?: number|null }} payload
 * Auth is optional: if a JWT is present the backend links the token to that user / faculty.
 */
export const registerDevice = (payload, options) => apiPost('/api/devices/register', payload, options)
export const unregisterDevice = (token, options) => apiDelete(`/api/devices/${encodeURIComponent(token)}`, options)
