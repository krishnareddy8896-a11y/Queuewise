import Cookies from 'js-cookie'

const DEFAULT_DEPLOYED_API = 'https://queuewise-7t76.vercel.app'
const isVercelHost =
  typeof window !== 'undefined' && window.location.hostname.endsWith('.vercel.app')

export const BASE_URL =
  import.meta.env.VITE_API_BASE_URL || (isVercelHost ? DEFAULT_DEPLOYED_API : '')
export const apiUrl = path => `${BASE_URL}${path}`

const ACCESS_TOKEN_KEY = 'jwt_token'
const REFRESH_TOKEN_KEY = 'refresh_token'

const COOKIE_OPTIONS = {
  expires: 30,
  sameSite: 'Lax',
}

export const getAccessToken = () => Cookies.get(ACCESS_TOKEN_KEY)
export const getRefreshToken = () => Cookies.get(REFRESH_TOKEN_KEY)

export const saveTokens = (access, refresh) => {
  if (access !== undefined) {
    Cookies.set(ACCESS_TOKEN_KEY, access, COOKIE_OPTIONS)
  }
  if (refresh !== undefined) {
    Cookies.set(REFRESH_TOKEN_KEY, refresh, COOKIE_OPTIONS)
  }
}

export const clearTokens = () => {
  Cookies.remove(ACCESS_TOKEN_KEY)
  Cookies.remove(REFRESH_TOKEN_KEY)
}

/**
 * Single error reader that handles both DRF error shapes:
 * - Login/detail errors:   { detail: "No active account found..." }
 * - Register/field errors: { username: ["A user with that username already exists."] }
 */
export function extractErrorMessage(data, fallback = 'Something went wrong. Please try again.') {
  if (!data) return fallback
  if (typeof data === 'string') return data
  if (typeof data.detail === 'string' && data.detail.trim()) return data.detail
  if (Array.isArray(data.non_field_errors) && data.non_field_errors.length > 0) {
    return String(data.non_field_errors[0])
  }
  if (typeof data === 'object') {
    for (const [key, val] of Object.entries(data)) {
      if (Array.isArray(val) && val.length > 0) {
        const label = key.replace(/_/g, ' ')
        return `${label.charAt(0).toUpperCase() + label.slice(1)}: ${val[0]}`
      }
      if (typeof val === 'string' && val.trim()) {
        return val
      }
    }
  }
  return fallback
}

/**
 * Single request helper for the entire app.
 * No screen calls fetch() directly or reads a cookie by name.
 */
export async function apiFetch(path, options = {}) {
  if (!BASE_URL) {
    const configErr = new Error(
      'Backend API URL is not configured (VITE_API_BASE_URL is missing). ' +
        'Set VITE_API_BASE_URL to your deployed Django backend URL in Vercel Environment Variables and redeploy.',
    )
    configErr.isConfigError = true
    configErr.status = 0
    throw configErr
  }

  const token = getAccessToken()
  const headers = {
    ...(options.headers || {}),
  }

  const hasBody = options.body !== undefined && options.body !== null
  if (hasBody && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }

  // Only attach Authorization when a token actually exists.
  // Sending "Bearer undefined" breaks public endpoints with 401!
  if (token !== undefined) {
    headers.Authorization = `Bearer ${token}`
  }

  let response
  try {
    response = await fetch(apiUrl(path), {
      ...options,
      headers,
      body: hasBody && typeof options.body !== 'string'
        ? JSON.stringify(options.body)
        : options.body,
    })
  } catch (err) {
    const networkErr = new Error('Unable to reach the QueueWise server. Please check that the backend is running on port 8000.')
    networkErr.isNetworkError = true
    networkErr.status = 0
    throw networkErr
  }

  // 204 No Content and 205 Reset Content legitimately have empty bodies.
  let data = null
  if (response.status !== 204 && response.status !== 205) {
    const contentType = response.headers.get('content-type') || ''
    if (contentType.includes('application/json')) {
      try {
        data = await response.json()
      } catch {
        data = null
      }
    } else {
      const text = await response.text()
      data = text || null
    }
  }

  return {
    ok: response.ok,
    status: response.status,
    data,
  }
}
