import { useEffect, useRef } from 'react'
import { useConfig } from '../context/ConfigContext'

const CHECK_EVERY = 5 * 60 * 1000
const SETTINGS_EVERY = 60 * 1000

function bundleOf(html) {
  const m = html.match(/<script[^>]+src="([^"]*\/assets\/[^"]+\.js)"/)
  return m ? m[1] : null
}

/**
 * Os painéis TV ficam abertos dias seguidos. De 5 em 5 minutos verifica se
 * houve deploy (o index.html aponta para outro bundle) e recarrega a página
 * sozinho — mas nunca a meio de uma chamada (`busy`).
 */
export function usePanelAutoUpdate(busy = false) {
  const busyRef = useRef(busy)
  const pending = useRef(false)
  const { reloadSettings } = useConfig()

  // Configurações (filas, legenda…) mudadas sem recarregar a TV
  useEffect(() => {
    const t = setInterval(reloadSettings, SETTINGS_EVERY)
    return () => clearInterval(t)
  }, [reloadSettings])

  useEffect(() => {
    busyRef.current = busy
    if (!busy && pending.current) window.location.reload()
  }, [busy])

  useEffect(() => {
    const el = document.querySelector('script[type="module"][src*="/assets/"]')
    const current = el && new URL(el.src, window.location.href).pathname
    if (!current) return // modo de desenvolvimento

    const t = setInterval(() => {
      if (!navigator.onLine) return
      fetch(`/?v=${Date.now()}`, { cache: 'no-store' })
        .then(r => (r.ok ? r.text() : ''))
        .then(html => {
          const latest = bundleOf(html)
          if (!latest || latest === current) return
          if (busyRef.current) pending.current = true
          else window.location.reload()
        })
        .catch(() => {})
    }, CHECK_EVERY)
    return () => clearInterval(t)
  }, [])
}
