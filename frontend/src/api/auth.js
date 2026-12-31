import { apiGet, apiPost } from './client.js'

export async function login(username, password) {
  const response = await apiPost('/api/auth/login', { username, password })
  return response.data
}

export async function logout() {
  await apiPost('/api/auth/logout')
}

export async function getMe() {
  const response = await apiGet('/api/auth/me')
  return response?.data?.user
}

export async function changePassword(currentPassword, newPassword) {
  const response = await apiPost('/api/auth/change-password', { currentPassword, newPassword })
  return response?.data?.user
}
