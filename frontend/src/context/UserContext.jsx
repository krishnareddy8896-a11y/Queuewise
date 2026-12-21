import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import {
  apiFetch,
  clearTokens,
  extractErrorMessage,
  getAccessToken,
  getRefreshToken,
  saveTokens,
} from '../api'

const UserContext = createContext(null)

export function UserProvider({ children }) {
  const [user, setUser] = useState(null)
  // Until profile request resolves (or we confirm no token exists),
  // React does NOT know whether the visitor is a citizen or staff.
  const [isUserLoaded, setIsUserLoaded] = useState(false)
  const [profileError, setProfileError] = useState(null)

  const loadProfile = useCallback(async () => {
    const token = getAccessToken()
    if (!token) {
      setUser(null)
      setProfileError(null)
      setIsUserLoaded(true)
      return null
    }

    try {
      const res = await apiFetch('/api/users/profile/')
      if (res.ok) {
        setUser(res.data)
        setProfileError(null)
        setIsUserLoaded(true)
        return res.data
      }
      if (res.status === 401) {
        // Broken or expired token — clear it so public endpoints work again.
        clearTokens()
        setUser(null)
        setProfileError(null)
        setIsUserLoaded(true)
        return null
      }
      setProfileError(extractErrorMessage(res.data, 'Could not load your profile.'))
      setIsUserLoaded(true)
      return null
    } catch (err) {
      setProfileError(err.message)
      setIsUserLoaded(true)
      return null
    }
  }, [])

  useEffect(() => {
    loadProfile()
  }, [loadProfile])

  const login = useCallback(
    async (username, password) => {
      const res = await apiFetch('/api/users/login/', {
        method: 'POST',
        body: { username, password },
      })
      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          data: res.data,
          message: extractErrorMessage(res.data, 'Invalid username or password.'),
        }
      }

      saveTokens(res.data.access, res.data.refresh)
      const profile = await loadProfile()
      return { ok: true, profile }
    },
    [loadProfile],
  )

  const logout = useCallback(async () => {
    // Order matters: POST the refresh token FIRST, clear cookies AFTER the answer!
    const refresh = getRefreshToken()
    try {
      if (refresh) {
        await apiFetch('/api/users/logout/', {
          method: 'POST',
          body: { refresh },
        })
      }
    } catch {
      // Even if the server is offline, clear local cookies cleanly.
    } finally {
      clearTokens()
      setUser(null)
      setProfileError(null)
      setIsUserLoaded(true)
    }
  }, [])

  const value = {
    user,
    isUserLoaded,
    profileError,
    isAuthenticated: Boolean(user),
    isStaff: Boolean(user?.is_staff_member),
    loadProfile,
    login,
    logout,
  }

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>
}

export function useUser() {
  const ctx = useContext(UserContext)
  if (!ctx) {
    throw new Error('useUser must be used within a UserProvider')
  }
  return ctx
}
