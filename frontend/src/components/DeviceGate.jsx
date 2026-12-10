import { useEffect, useState } from 'react'
import { useConfig } from '../context/ConfigContext'
import { getDevice } from '../services/api'

/**
 * Com "só aparelhos autorizados" ligado, um aparelho desconhecido vê só um código
 * para o administrador o autorizar em Configurações. Quando é autorizado, a página volta sozinha.
 * Estilos escritos à mão: este ecrã também aparece nas TVs antigas.
 */
export default function DeviceGate({ children }) {
  const [code, setCode] = useState(undefined)   // undefined = autorizado ou ainda a ver
  const { hospitalName, logoUrl } = useConfig()

  useEffect(() => {
    let alive = true
    const check = () => getDevice().then(({ data }) => {
      if (!alive) return
      if (data.locked && !data.approved) setCode(data.code ?? null)
      else setCode(c => { if (c !== undefined) window.location.reload(); return undefined })
    }).catch(() => {})
    check()
    window.addEventListener('device-blocked', check)
    return () => { alive = false; window.removeEventListener('device-blocked', check) }
  }, [])

  useEffect(() => {
    if (code === undefined) return
    const t = setInterval(() => getDevice().then(({ data }) => { if (!data.locked || data.approved) window.location.reload() }).catch(() => {}), 5000)
    return () => clearInterval(t)
  }, [code])

  if (code === undefined) return children

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center', background: '#f1f5f9', fontFamily: 'system-ui, sans-serif', color: '#1e293b' }}>
      <img src={logoUrl} alt="" style={{ width: 88, height: 88, objectFit: 'contain' }} />
      <p style={{ fontSize: 18, fontWeight: 700, marginTop: 12 }}>{hospitalName}</p>
      <div style={{ marginTop: 28, background: '#fff', borderRadius: 20, padding: '28px 32px', maxWidth: 420, boxShadow: '0 4px 20px rgba(15,23,42,0.08)' }}>
        <p style={{ fontSize: 40, margin: 0 }}>🔒</p>
        <p style={{ fontSize: 20, fontWeight: 700, marginTop: 8 }}>Este aparelho ainda não está autorizado</p>
        {code ? (
          <>
            <p style={{ fontSize: 15, color: '#475569', marginTop: 12 }}>Mostre este código ao administrador. Ele autoriza-o em <b>Configurações → Aparelhos autorizados</b>.</p>
            <p style={{ fontSize: 44, fontWeight: 800, letterSpacing: 8, fontFamily: 'ui-monospace, monospace', margin: '18px 0 6px', color: '#0369a1' }}>{code}</p>
            <p style={{ fontSize: 13, color: '#64748b' }}>A página abre sozinha quando for autorizado.</p>
          </>
        ) : (
          <p style={{ fontSize: 15, color: '#475569', marginTop: 12 }}>Por agora o sistema só funciona nos aparelhos do hospital.</p>
        )}
      </div>
    </div>
  )
}
