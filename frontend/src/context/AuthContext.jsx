import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { login as apiLogin, logout as apiLogout, getMe, pinLogin as apiPinLogin } from '../services/api'
import { clearMyOffice } from '../hooks/useMyOffice'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('auth_user')) } catch { return null }
  })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('auth_token')
    if (!token) { setLoading(false); return }
    getMe()
      .then(({ data }) => setUser(data))
      // Só um 401 termina a sessão: uma falha de rede não obriga a entrar de novo
      .catch(err => { if (err.response?.status === 401) setUser(null) })
      .finally(() => setLoading(false))
  }, [])

  async function login(email, password) {
    const { data } = await apiLogin({ email, password })
    return startSession(data)
  }

  // Entrada rápida: conta guardada neste dispositivo + PIN
  async function loginWithPin(quick, pin) {
    const { data } = await apiPinLogin({ id: quick.id, secret: quick.secret, pin })
    return startSession(data)
  }

  function startSession(data) {
    clearMyOffice()
    localStorage.setItem('auth_token', data.token)
    localStorage.setItem('auth_user', JSON.stringify(data.user))
    setUser(data.user)
    return data.user
  }

  async function logout() {
    try { await apiLogout() } catch { /* sem efeito: a acção seguinte trata do resto */ }
    localStorage.removeItem('auth_token')
    localStorage.removeItem('auth_user')
    clearMyOffice()
    setUser(null)
  }

  const updateUser = useCallback(u => { localStorage.setItem('auth_user', JSON.stringify(u)); setUser(u) }, [])

  return (
    <AuthContext.Provider value={{ user, loading, login, loginWithPin, startSession, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
