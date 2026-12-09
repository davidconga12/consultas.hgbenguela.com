import { useState, useEffect, useRef, useCallback } from 'react'
import echo from '../services/echo'

const POLL_EVERY = 20000   // recurso: se o tempo real falhar, o ecrã actualiza-se na mesma

/**
 * Carrega dados e volta a carregá-los sempre que a fila muda.
 * const { data, error, reload, updatedAt } = useLive(() => getTickets(...), [dependências])
 */
export function useLive(load, deps = []) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const [updatedAt, setUpdatedAt] = useState(null)
  const loadRef = useRef(load)
  loadRef.current = load
  const seq = useRef(0)

  const reload = useCallback(() => {
    const n = ++seq.current          // uma resposta atrasada nunca apaga uma mais nova
    return loadRef.current()
      .then(res => { if (n === seq.current) { setData(res.data); setError(false); setUpdatedAt(new Date()) } })
      .catch(() => { if (n === seq.current) setError(true) })
  }, [])

  useEffect(() => { reload() }, deps) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const channel = echo.channel('vez.fila')
    channel.listen('.queue.changed', reload)
    const t = setInterval(reload, POLL_EVERY)
    return () => { channel.stopListening?.('.queue.changed', reload); clearInterval(t) }
  }, [reload])

  return { data, error, reload, updatedAt }
}
