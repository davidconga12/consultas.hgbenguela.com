import { useEffect, useRef } from 'react'

const STEP_MS = 40     // 1 px a cada 40 ms ≈ 25 px/s, legível de longe
const PAUSE_MS = 5000  // pausa no topo e no fim

/**
 * Painéis TV sem ninguém a mexer: quando os cartões não cabem no ecrã,
 * desliza devagar até ao fim, pára, volta ao topo e repete.
 */
export function useAutoScroll() {
  const ref = useRef(null)

  useEffect(() => {
    let pausedUntil = Date.now() + PAUSE_MS
    let pos = 0
    const t = setInterval(() => {
      const el = ref.current
      if (!el || Date.now() < pausedUntil) return
      const max = el.scrollHeight - el.clientHeight
      if (max <= 2) { pos = 0; el.scrollTop = 0; return }   // cabe tudo: não desliza
      if (pos >= max) {
        pos = 0
        el.scrollTop = 0
        pausedUntil = Date.now() + PAUSE_MS
        return
      }
      pos = Math.min(pos + 1, max)
      el.scrollTop = pos
      if (pos >= max) pausedUntil = Date.now() + PAUSE_MS
    }, STEP_MS)
    return () => clearInterval(t)
  }, [])

  return ref
}
