import { useEffect } from 'react'

const CHECK_EVERY = 5 * 60 * 1000
const IDLE_FOR    = 90 * 1000      // sem toques há 1,5 min
const TRY_EVERY   = 15 * 1000

function bundleOf(html) {
  const m = html.match(/<script[^>]+src="([^"]*\/assets\/[^"]+\.js)"/)
  return m ? m[1] : null
}

// Ninguém a meio de alguma coisa: sem janela aberta nem campo a ser escrito
function safeToReload(lastTouch) {
  if (Date.now() - lastTouch < IDLE_FOR) return false
  if (document.querySelector('.modal-overlay')) return false
  const el = document.activeElement
  return !(el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))
}

/**
 * Nos tablets do quiosque o sistema fica aberto dias seguidos: depois de um
 * deploy recarrega sozinho, mas só com o tablet parado (para não perder uma
 * ficha a meio). Nos computadores não faz nada — basta recarregar a página.
 */
export function useAppAutoUpdate() {
  useEffect(() => {
    if (typeof window.AndroidKiosk === 'undefined') return
    const el = document.querySelector('script[type="module"][src*="/assets/"]')
    const current = el && new URL(el.src, window.location.href).pathname
    if (!current) return // modo de desenvolvimento

    let lastTouch = Date.now()
    let pending = false
    const touched = () => { lastTouch = Date.now() }
    const events = ['pointerdown', 'keydown', 'touchstart']
    events.forEach(e => window.addEventListener(e, touched, { passive: true }))

    const check = setInterval(() => {
      if (pending || !navigator.onLine) return
      fetch(`/?v=${Date.now()}`, { cache: 'no-store' })
        .then(r => (r.ok ? r.text() : ''))
        .then(html => {
          const latest = bundleOf(html)
          if (latest && latest !== current) pending = true
        })
        .catch(() => {})
    }, CHECK_EVERY)

    const tryReload = setInterval(() => {
      if (pending && safeToReload(lastTouch)) window.location.reload()
    }, TRY_EVERY)

    return () => {
      clearInterval(check)
      clearInterval(tryReload)
      events.forEach(e => window.removeEventListener(e, touched))
    }
  }, [])
}
