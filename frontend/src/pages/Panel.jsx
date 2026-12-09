import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import CallOverlay from '../components/CallOverlay'
import Logo from '../components/Logo'
import PanelExitButton from '../components/PanelExitButton'
import { useConfig } from '../context/ConfigContext'
import { kiosk, speak } from '../hooks/useBeep'
import { useAutoScroll } from '../hooks/useAutoScroll'
import { useCallAnnouncer } from '../hooks/useCalls'
import { useKioskManifest } from '../hooks/useKioskManifest'
import { useLegacyPanelCss } from '../hooks/useLegacyPanelCss'
import { useLive } from '../hooks/useLive'
import { usePanelAutoUpdate } from '../hooks/usePanelAutoUpdate'
import { getDisplay } from '../services/api'

const BG = '#0a0d14'
const SOFT = '#94a3b8'
const SKY = '#38bdf8'
const LINE = '1px solid rgba(255,255,255,0.07)'
const CARD = { background: 'linear-gradient(145deg,#1a1f2e,#12151f)', border: LINE }
// Escritas por extenso para o build as encontrar
const COLUMNS = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4' }

function enterFullscreen() {
  const el = document.documentElement
  const ask = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen
  if (ask) Promise.resolve(ask.call(el)).catch(() => {})
}

/**
 * /painel?especialidades=1,2 — TV da sala de espera.
 * Corre em TVs antigas: margens em vez de "gap" em flex, cores simples.
 */
export default function Panel() {
  const [params] = useSearchParams()
  const filter = params.get('especialidades') ?? ''
  const ids = filter.split(',').map(Number).filter(Boolean)
  const { settings, hospitalName, hospitalSubtitle } = useConfig()
  const { data, error, updatedAt } = useLive(() => getDisplay(filter ? { especialidades: filter } : {}), [filter])
  const [started, setStarted] = useState(!!kiosk)   // no quiosque o som não precisa de toque
  const { activeCall } = useCallAnnouncer({ specialties: ids, enabled: started })
  useLegacyPanelCss()
  useKioskManifest()
  usePanelAutoUpdate(!!activeCall)

  if (!started) {
    return (
      <button autoFocus onClick={() => { enterFullscreen(); speak('Painel ligado.'); setStarted(true) }}
        className="h-screen-safe w-full flex flex-col items-center justify-center text-white" style={{ background: BG }}>
        <Logo size={176} />
        <span className="block text-4xl font-black mt-8">{hospitalName}</span>
        <span className="block text-2xl mt-2" style={{ color: SOFT }}>{hospitalSubtitle}</span>
        <span className="block mt-16 px-10 py-5 rounded-2xl text-2xl font-bold" style={{ background: '#0284c7' }}>▶ Toque para iniciar</span>
        <span className="block mt-4 text-lg" style={{ color: SOFT }}>Abre em ecrã inteiro e liga o som</span>
      </button>
    )
  }

  const specialties = data?.specialties ?? []
  const calls = data?.calls ?? []
  const last = calls[0]
  const n = specialties.length
  const columns = n <= 1 ? 1 : n === 2 || n === 4 ? 2 : n > 6 ? 4 : 3

  return (
    <div className="h-screen-safe overflow-hidden flex flex-col text-white" style={{ background: BG }}>
      <header className="flex items-center justify-between px-8 py-4 flex-shrink-0" style={{ background: 'linear-gradient(180deg,#0d1929,#0a0d14)', borderBottom: LINE }}>
        <div className="flex items-center">
          <Logo size={68} className="mr-5" />
          <div>
            <p className="text-3xl font-black leading-tight">{hospitalName}</p>
            <p className="text-lg" style={{ color: SOFT }}>{hospitalSubtitle}</p>
          </div>
        </div>
        <div className="flex items-center">
          <p className="flex items-center text-base mr-10" style={{ color: error ? '#fca5a5' : '#86efac' }}>
            <span className={`w-2.5 h-2.5 rounded-full mr-2 ${error ? '' : 'animate-pulse'}`} style={{ background: error ? '#ef4444' : '#4ade80' }} />
            {error ? 'Sem ligação' : updatedAt ? 'Em directo' : 'A ligar…'}
          </p>
          <Clock />
        </div>
      </header>
      {settings.panel_notice && (
        <p className="px-8 py-3 text-2xl font-bold text-center flex-shrink-0" style={{ background: '#b45309' }}>📢 {settings.panel_notice}</p>
      )}

      <main className="flex-1 flex min-h-0 p-4">
        <section className="w-1/3 flex flex-col flex-shrink-0 pr-4">
          <div className="rounded-2xl p-6 text-center flex-shrink-0" style={{ background: 'linear-gradient(145deg,#1a1f2e,#0d1117)', border: `2px solid ${last ? '#0ea5e9' : 'rgba(255,255,255,0.08)'}` }}>
            <h1 className="text-xl font-bold" style={{ color: SOFT }}>📢 Última chamada</h1>
            {last ? (
              <>
                <p className="text-7xl font-black leading-none mt-4">{last.number}</p>
                {last.name && <p className="text-3xl font-semibold mt-3">{last.name}</p>}
                <p className="text-4xl font-black mt-4" style={{ color: SKY }}>{last.destination}</p>
              </>
            ) : <p className="mt-3 text-2xl" style={{ color: SOFT }}>Aguarde a sua chamada</p>}
          </div>
          {calls.length > 1 && (
            <div className="rounded-2xl mt-4 px-6 py-4 flex-1 min-h-0 overflow-hidden" style={CARD}>
              <h2 className="text-xl font-bold mb-1" style={{ color: SOFT }}>Anteriores</h2>
              <ul>
                {calls.slice(1, 9).map(c => (
                  <li key={c.id} className="flex items-center justify-between py-3 text-2xl" style={{ borderBottom: LINE }}>
                    <span className="font-bold">{c.number}</span><span style={{ color: SOFT }}>{c.destination}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className={`flex-1 min-w-0 grid gap-4 overflow-hidden ${COLUMNS[columns]}`} style={{ gridAutoRows: 'minmax(0, 1fr)' }}>
          {specialties.map(s => <Queue key={s.id} specialty={s} />)}
          {data && n === 0 && <p className="text-2xl" style={{ color: SOFT }}>Sem especialidades em funcionamento.</p>}
        </section>
      </main>

      {activeCall && <CallOverlay key={activeCall.id} call={activeCall} />}
      <PanelExitButton />
    </div>
  )
}

function Queue({ specialty: s }) {
  const scroll = useAutoScroll()
  return (
    <div className="rounded-2xl flex flex-col min-h-0 overflow-hidden" style={CARD}>
      <div className="h-1.5 flex-shrink-0" style={{ background: '#0ea5e9' }} />
      <div className="px-5 py-3 flex items-center justify-between flex-shrink-0" style={{ borderBottom: LINE }}>
        <div className="min-w-0">
          <h2 className="text-2xl font-black truncate">{s.name}</h2>
          {s.in_triage > 0 && <p className="text-lg" style={{ color: SOFT }}>{s.in_triage} na triagem</p>}
        </div>
        <p className="text-right flex-shrink-0 ml-4">
          <span className="block text-3xl font-black leading-none" style={{ color: SKY }}>{s.waiting.length}</span>
          <span className="text-base" style={{ color: SOFT }}>em espera</span>
        </p>
      </div>
      {s.in_office.length > 0 && (
        <ul className="px-5 py-2 flex-shrink-0" style={{ background: 'rgba(14,165,233,0.16)' }}>
          {s.in_office.map(t => (
            <li key={t.id} className="py-1 flex items-center justify-between">
              <span className="text-2xl font-black">{t.number}</span><span className="text-xl font-semibold" style={{ color: SKY }}>{t.office}</span>
            </li>
          ))}
        </ul>
      )}
      <ul ref={scroll} className="px-5 py-2 overflow-hidden min-h-0 flex-1">
        {s.waiting.map(t => (
          <li key={t.id} className="py-2 truncate" style={{ borderBottom: LINE }}>
            <span className="text-2xl font-bold mr-4">{t.number}</span><span className="text-2xl" style={{ color: '#cbd5e1' }}>{t.name}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="text-right">
      <p className="text-4xl font-black font-mono leading-none">{now.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</p>
      <p className="text-lg mt-1" style={{ color: SOFT }}>{now.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
    </div>
  )
}
