export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')

export function apiUrl(path = '') {
  if (!path) return ''
  if (/^https?:\/\//i.test(path)) return path
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${API_BASE_URL}${normalized}`
}

async function request(path, options = {}) {
  const { method = 'GET', body, headers = {}, signal } = options
  const reqHeaders = { ...headers }

  let formattedBody = body
  if (body !== undefined && !(body instanceof FormData)) {
    reqHeaders['Content-Type'] = 'application/json'
    formattedBody = JSON.stringify(body)
  }

  const url = apiUrl(path)
  const response = await fetch(url, {
    method,
    headers: reqHeaders,
    body: formattedBody,
    credentials: 'include',
    signal,
  })

  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }

  if (!response.ok) {
    if (response.status === 401 && !/^\/api\/auth\/(?:(?:cr\/|admin\/)?login|me)/.test(path)) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('tt:unauthorized'))
        const currentPath = window.location.pathname
        if (currentPath !== '/login' && currentPath !== '/admin/login' && currentPath !== '/cr/login') {
          window.location.assign('/login')
        }
      }
    }

    const message = data?.error?.message || `Request failed (${response.status})`
    const error = new Error(message)
    error.status = response.status
    error.code = data?.error?.code
    error.fields = data?.error?.fields
    error.clashes = data?.error?.clashes
    error.data = data
    throw error
  }

  return data
}

export const apiGet = (path, options) => request(path, { ...options, method: 'GET' })
export const apiPost = (path, body, options) => request(path, { ...options, method: 'POST', body })
export const apiPut = (path, body, options) => request(path, { ...options, method: 'PUT', body })
export const apiDelete = (path, options) => request(path, { ...options, method: 'DELETE' })
