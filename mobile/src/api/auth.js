// Mirror of frontend/src/api/auth.js. Token storage is async (expo-secure-store).
import { apiGet, apiPost, clearAuthToken, setAuthToken } from './client.js'

export async function login(username, password) {
  const response = await apiPost('/api/auth/login', { username, password })
  if (response?.data?.token) {
    await setAuthToken(response.data.token)
  }
  return response.data
}

export async function logout() {
  try {
    await apiPost('/api/auth/logout')
  } catch {
    // Server-side logout only clears the cookie; the bearer token is discarded locally regardless.
  } finally {
    await clearAuthToken()
  }
}

export async function getMe(options) {
  const response = await apiGet('/api/auth/me', options)
  return response?.data?.user
}
