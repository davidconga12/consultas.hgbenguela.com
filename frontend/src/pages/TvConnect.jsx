import { useState, useEffect } from 'react'
import QRCode from 'qrcode'
import { createTvPairing, getTvPairing } from '../services/api'
import { useLegacyPanelCss } from '../hooks/useLegacyPanelCss'
import { useConfig } from '../context/ConfigContext'

export const TV_PANEL_KEY = 'tv_panel'
const POLL_EVERY = 4000

function savedPanel() {
  try { return localStorage.getItem(TV_PANEL_KEY) } catch { return null }
}

/**
 * /tv — ecrã para ligar uma TV sem teclado nem câmara: mostra um código QR,
 * o administrador lê-o com o telemóvel e escolhe o painel; a TV abre-o e
 * guarda-o (da próxima vez /tv vai directo). /tv?novo=1 volta a mostrar o código.
 */
export default function TvConnect() {
  const { hospitalName } = useConfig()
  const fresh = new URLSearchParams(window.location.search).has('novo')
  const [pairing, setPairing] = useState(null)
  const [qr, setQr]           = useState('')
  const [error, setError]     = useState('')
  const [attempt, setAttempt] = useState(0)

  useLegacyPanelCss()

  useEffect(() => {
    const saved = savedPanel()
    if (saved && !fresh) window.location.replace(saved)
  }, [fresh])

  // Código novo (e outro quando expira)
  useEffect(() => {
    if (pairing || (savedPanel() && !fresh)) return
    let retry
    createTvPairing()
      .then(({ data }) => { setPairing(data); setError('') })
      .catch(() => { setError('Sem ligação ao servidor. A tentar de novo…'); retry = setTimeout(() => setAttempt(a => a + 1), 10000) })
    return () => clearTimeout(retry)
  }, [pairing, fresh, attempt])

  useEffect(() => {
    if (!pairing) return
    const link = `${window.location.origin}/ligar-tv/${pairing.code}`
    QRCode.toDataURL(link, { width: 480, margin: 1 }).then(setQr).catch(() => {})

    const t = setInterval(() => {
      getTvPairing(pairing.code, pairing.token)
        .then(({ data }) => {
          if (!data.path) return
          try { localStorage.setItem(TV_PANEL_KEY, data.path) } catch { /* sem armazenamento: abre na mesma */ }
          window.location.replace(data.path)
        })
        .catch(err => { if (err.response?.status === 404) setPairing(null) })
    }, POLL_EVERY)
    return () => clearInterval(t)
  }, [pairing])

  return (
    <div className="h-screen-safe text-white flex items-center justify-center p-8" style={{ background: '#0a0d14' }}>
      <div className="flex items-center space-x-12">
        <div className="bg-white rounded-2xl p-4">
          {qr
            ? <img src={qr} alt="Código QR" className="w-80 h-80" />
            : <div className="w-80 h-80 flex items-center justify-center text-gray-400">A preparar…</div>}
        </div>
        <div className="max-w-md">
          <p className="text-sky-300 text-lg font-semibold">{hospitalName}</p>
          <h1 className="text-4xl font-bold mt-1">Ligar esta TV</h1>
          <ol className="mt-6 space-y-3 text-xl text-gray-200 list-decimal pl-6">
            <li>No telemóvel, aponte a câmara para o código QR.</li>
            <li>Entre como administrador.</li>
            <li>Escolha o que esta TV vai mostrar e carregue em <strong>Ligar esta TV</strong>.</li>
          </ol>
          {pairing && (
            <p className="mt-8 text-gray-400 text-lg">
              Código: <span className="font-mono text-3xl text-white tracking-widest">{pairing.code}</span>
            </p>
          )}
          {error && <p className="mt-4 text-amber-300 text-lg">{error}</p>}
        </div>
      </div>
    </div>
  )
}
