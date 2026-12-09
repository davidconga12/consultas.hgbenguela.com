import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '../context/AuthContext'
import { setOfficeApi } from '../services/api'

// Consultório onde o médico está a trabalhar (gravado no servidor). Aqui só se
// lembra que já o confirmou nesta sessão: ao entrar de novo, pergunta-se outra vez.
const KEY = 'office_confirmed_by'
const EVENT = 'my-office-change'

function read() {
  try { return Number(localStorage.getItem(KEY)) || null } catch { return null }
}

export function clearMyOffice() {
  try { localStorage.removeItem(KEY) } catch { /* sem armazenamento */ }
  window.dispatchEvent(new Event(EVENT))
}

export function useMyOffice() {
  const { user, updateUser } = useAuth()
  const [confirmedBy, setConfirmedBy] = useState(read)

  useEffect(() => {
    const sync = () => setConfirmedBy(read())
    window.addEventListener(EVENT, sync)
    return () => window.removeEventListener(EVENT, sync)
  }, [])

  const setOffice = useCallback(async id => {
    const { data } = await setOfficeApi(id)
    updateUser(data)
    try { localStorage.setItem(KEY, String(data.id)) } catch { /* sem armazenamento */ }
    window.dispatchEvent(new Event(EVENT))
  }, [updateUser])

  return { office: user?.office ?? null, chosen: !!user && !!user.office && confirmedBy === user.id, setOffice }
}
