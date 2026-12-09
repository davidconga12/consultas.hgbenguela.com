import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useConfig } from '../context/ConfigContext'

// Termina a sessão depois de X minutos sem uso (Configurações → Segurança).
// A última actividade é partilhada entre separadores via localStorage.
const KEY = 'last_activity'
const EVENTS = ['pointerdown', 'keydown', 'touchstart', 'scroll', 'mousemove']

function touch() {
  try { localStorage.setItem(KEY, String(Date.now())) } catch { /* sem storage */ }
}

export function useIdleLogout() {
  const { user, logout } = useAuth()
  const { sessionIdleMinutes } = useConfig()
  const navigate = useNavigate()

  useEffect(() => {
    if (!user || !sessionIdleMinutes) return
    touch()
    let last = 0
    const onActivity = () => {
      const now = Date.now()
      if (now - last > 5000) { last = now; touch() }   // no máx. 1 escrita / 5 s
    }
    EVENTS.forEach(e => window.addEventListener(e, onActivity, { passive: true }))

    const timer = setInterval(async () => {
      let lastActivity = Date.now()
      try { lastActivity = Number(localStorage.getItem(KEY)) || Date.now() } catch { /* sem storage */ }
      if (Date.now() - lastActivity >= sessionIdleMinutes * 60000) {
        clearInterval(timer)
        await logout()
        navigate('/login?inactivo=1', { replace: true })
      }
    }, 30000)

    return () => {
      EVENTS.forEach(e => window.removeEventListener(e, onActivity))
      clearInterval(timer)
    }
  }, [user?.id, sessionIdleMinutes])
}
