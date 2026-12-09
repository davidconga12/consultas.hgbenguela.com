import { useState, useEffect, useRef } from 'react'
import echo from '../services/echo'
import { announceCall } from './useBeep'
import { useConfig } from '../context/ConfigContext'

export const CALL_DURATION = 12000

// Escuta as chamadas em tempo real. `onCall` é chamado para cada nova chamada.
export function useCalls({ onCall } = {}) {
  const onCallRef = useRef(onCall)
  useEffect(() => { onCallRef.current = onCall }, [onCall])

  useEffect(() => {
    const handler = ({ call }) => onCallRef.current?.(call)
    const channel = echo.channel('vez.fila')
    channel.listen('.ticket.called', handler)

    // não usar echo.leave: o canal é partilhado com useTickets
    return () => channel.stopListening?.('.ticket.called', handler)
  }, [])

}

// Para os painéis TV: filtra por especialidades, mostra uma chamada de cada vez e
// anuncia-a com som e voz (n vezes — Configurações → Hospital).
export function useCallAnnouncer({ specialties = [], enabled = true } = {}) {
  const { callAnnounceTimes } = useConfig()
  const timesRef = useRef(callAnnounceTimes)
  timesRef.current = callAnnounceTimes
  const [queue, setQueue]           = useState([])
  const [activeCall, setActiveCall] = useState(null)
  const matches = c => !specialties.length || specialties.includes(c.specialty_id)
  const matchesRef = useRef(matches)
  matchesRef.current = matches

  useCalls({
    onCall: call => { if (enabled && matchesRef.current(call)) setQueue(q => [...q, call]) },
  })

  useEffect(() => {
    if (activeCall || queue.length === 0) return
    const [next, ...rest] = queue
    setQueue(rest)
    setActiveCall(next)
  }, [activeCall, queue])

  useEffect(() => {
    if (!activeCall) return
    let cancelled = false
    let timer
    const started = Date.now()
    ;(async () => {
      // O servidor manda o número de repetições com a chamada; a configuração
      // carregada no arranque do painel fica só como recurso
      const times = Number(activeCall.announce_times) || timesRef.current || 1
      for (let i = 0; i < times && !cancelled; i++) {
        await announceCall(activeCall)
      }
      const wait = Math.max(2000, CALL_DURATION - (Date.now() - started))
      timer = setTimeout(() => { if (!cancelled) setActiveCall(null) }, wait)
    })()
    return () => { cancelled = true; clearTimeout(timer) }
  }, [activeCall])

  return { activeCall }
}
