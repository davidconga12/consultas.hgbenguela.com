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
import { colorOf } from '../utils/panelColors'

const BG = '#070a12'
const SOFT = '#94a3b8'
const DIM = '#64748b'
const LINE = '1px solid rgba(255,255,255,0.07)'
const CARD = { background: 'linear-gradient(160deg,#161c2b 0%,#0f1420 100%)', border: LINE, boxShadow: '0 10px 30px rgba(0,0,0,0.35)' }
// Transparências em hex de 8 dígitos (`${color}22`): as TVs antigas conhecem.

function enterFullscreen() {
  const el = document.documentElement
  const ask = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen
  if (ask) Promise.resolve(ask.call(el)).catch(() => {})
}

function useNow(every = 1000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), every)
    return () => clearInterval(t)
  }, [every])
  return now
}

const hhmm = iso => iso ? new Date(iso).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }) : ''
function ago(iso, now) {
  const min = Math.floor((now - new Date(iso)) / 60000)
  return min < 1 ? 'agora mesmo' : min < 60 ? `há ${min} min` : `às ${hhmm(iso)}`
}

/**
 * /painel?especialidades=1,2 — TV da sala de espera.
 * Corre em TVs antigas: margens em vez de "gap" em flex, cores simples, sem "inset".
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
        className="h-screen-safe w-full flex flex-col items-center justify-center text-white"
        style={{ background: `radial-gradient(circle at 50% 35%, #0c2a44 0%, ${BG} 60%)` }}>
        <Logo size={176} />
        <span className="block text-5xl font-black mt-8">{hospitalName}</span>
        <span className="block text-2xl mt-3" style={{ color: SOFT }}>{hospitalSubtitle}</span>
        <span className="block mt-16 px-12 py-5 rounded-full text-2xl font-bold" style={{ background: '#0284c7', boxShadow: '0 0 60px rgba(2,132,199,0.55)' }}>▶ Toque para iniciar</span>
        <span className="block mt-5 text-lg" style={{ color: SOFT }}>Abre em ecrã inteiro e liga o som</span>
      </button>
    )
  }

  const specialties = data?.specialties ?? []
  const calls = data?.calls ?? []
  const n = specialties.length
  const waiting = specialties.reduce((a, s) => a + s.waiting.length, 0)
  const inside = specialties.reduce((a, s) => a + s.in_office.length, 0)

  return (
    <div className="h-screen-safe overflow-hidden flex flex-col text-white" style={{ background: BG }}>
      <header className="flex items-center justify-between px-8 py-4 flex-shrink-0" style={{ background: 'linear-gradient(90deg,#0b1a2e 0%,#070a12 70%)', borderBottom: LINE }}>
        <div className="flex items-center min-w-0">
          <div className="rounded-2xl p-1.5 mr-5 flex-shrink-0" style={{ background: '#ffffff', boxShadow: '0 0 30px rgba(56,189,248,0.25)' }}>
            <Logo size={60} />
          </div>
          <div className="min-w-0">
            <p className="text-3xl font-black leading-tight truncate">{hospitalName}</p>
            <p className="text-lg" style={{ color: SOFT }}>{hospitalSubtitle}</p>
          </div>
        </div>
        <div className="flex items-center flex-shrink-0">
          <Stat value={waiting} label="em espera" color="#38bdf8" />
          <Stat value={inside} label="no consultório" color="#34d399" />
          <p className="flex items-center text-base font-semibold px-4 py-2 rounded-full mr-8"
            style={{ color: error ? '#fca5a5' : '#86efac', background: error ? 'rgba(239,68,68,0.12)' : 'rgba(74,222,128,0.10)' }}>
            <span className={`w-2.5 h-2.5 rounded-full mr-2 ${error ? '' : 'animate-pulse'}`} style={{ background: error ? '#ef4444' : '#4ade80' }} />
            {error ? 'Sem ligação' : updatedAt ? 'Em directo' : 'A ligar…'}
          </p>
          <Clock />
        </div>
      </header>
      {settings.panel_notice && (
        <p className="px-8 py-3 text-2xl font-bold text-center flex-shrink-0" style={{ background: 'linear-gradient(90deg,#92400e,#b45309,#92400e)' }}>📢 {settings.panel_notice}</p>
      )}

      <main className="flex-1 flex min-h-0 p-5">
        <section className="flex flex-col flex-shrink-0 pr-5" style={{ width: '52%' }}>
          <Calling call={calls[0]} />
          {calls.length > 1 && <Previous calls={calls.slice(1, 9)} />}
        </section>
        <section className="flex-1 min-w-0 flex flex-col min-h-0">
          {data && n === 0 ? <p className="text-2xl" style={{ color: SOFT }}>Sem especialidades em funcionamento.</p> : <Queue specialties={specialties} />}
        </section>

      </main>

      <Hints />
      {activeCall && <CallOverlay key={activeCall.id} call={activeCall} />}
      <PanelExitButton />
    </div>
  )
}

function Stat({ value, label, color }) {
  return (
    <div className="text-right mr-8">
      <p className="text-3xl font-black leading-none" style={{ color }}>{value}</p>
      <p className="text-sm mt-1" style={{ color: SOFT }}>{label}</p>
    </div>
  )
}

/** A chamada mais recente, em grande. */
function Calling({ call }) {
  const now = useNow(15000)
  const color = call ? colorOf(call.specialty_id) : '#38bdf8'
  const fresh = call && now - new Date(call.created_at) < 120000
  return (
    <div className="relative rounded-3xl overflow-hidden text-center flex-shrink-0"
      style={{ background: call ? `radial-gradient(circle at 50% 0%, ${color}33 0%, #111827 65%)` : CARD.background, border: `2px solid ${call ? color : 'rgba(255,255,255,0.08)'}`, boxShadow: call ? `0 0 50px ${color}40` : 'none' }}>
      <div className="h-1.5" style={{ background: call ? color : 'transparent' }} />
      <div className="px-6 pt-5 pb-7">
        <p className="inline-flex items-center text-lg font-bold uppercase tracking-widest px-4 py-1.5 rounded-full"
          style={{ color: call ? color : SOFT, background: call ? `${color}1f` : 'rgba(255,255,255,0.05)' }}>
          {fresh && <span className="w-2.5 h-2.5 rounded-full mr-2 animate-pulse" style={{ background: color }} />}
          {call ? 'Última chamada' : 'Chamadas'}
        </p>
        {call ? (
          <>
            <p className="font-black leading-none mt-5" style={{ fontSize: '6.5rem', letterSpacing: '-0.02em' }}>{call.number}</p>
            {call.name && <p className="text-3xl font-semibold mt-3" style={{ color: '#e2e8f0' }}>{call.name}</p>}
            <p className="text-xl mt-6" style={{ color: SOFT }}>Dirija-se a</p>
            <p className="inline-block mt-2 px-7 py-3 rounded-2xl text-4xl font-black" style={{ background: color, color: '#06111c' }}>{call.destination}</p>
            <p className="text-lg mt-4" style={{ color: DIM }}>{ago(call.created_at, now)}</p>
          </>
        ) : (
          <>
            <p className="text-6xl mt-8">🔔</p>
            <p className="mt-5 text-3xl font-bold">Aguarde a sua chamada</p>
            <p className="mt-2 mb-4 text-xl" style={{ color: SOFT }}>O número aparece aqui e é dito em voz alta</p>
          </>
        )}
      </div>
    </div>
  )
}

function Previous({ calls }) {
  return (
    <div className="rounded-3xl mt-5 px-6 py-4 flex-1 min-h-0 overflow-hidden" style={CARD}>
      <h2 className="text-lg font-bold uppercase tracking-widest mb-1" style={{ color: DIM }}>Chamadas anteriores</h2>
      <Heads senha={SMALL_SENHA} area={SMALL_AREA} />
      <ul>
        {calls.map(c => (
          <li key={c.id} className="flex items-center py-3" style={{ borderBottom: LINE }}>
            <span className="flex items-center flex-shrink-0" style={{ width: SMALL_SENHA }}>
              <span className="w-3 h-3 rounded-full mr-3 flex-shrink-0" style={{ background: colorOf(c.specialty_id) }} />
              <span className="text-2xl font-black">{c.number}</span>
            </span>
            <span className="flex-1 min-w-0 truncate text-xl" style={{ color: '#cbd5e1' }}>{c.name || '—'}</span>
            <span className="truncate text-xl font-semibold text-right ml-3 flex-shrink-0" style={{ width: SMALL_AREA, color: '#e2e8f0' }}>{c.destination}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Queue({ specialties }) {
  const scroll = useAutoScroll()
  const inside = specialties.flatMap(s => s.in_office.map(t => ({ ...t, specialty: s })))
  const longest = Math.max(0, ...specialties.map(s => s.waiting.length))
  const waiting = []
  for (let k = 0; k < longest; k++) {
    specialties.forEach(s => { if (s.waiting[k]) waiting.push({ ...s.waiting[k], specialty: s, next: k === 0 }) })
  }
  const triage = specialties.reduce((a, s) => a + s.in_triage, 0)
  return (
    <div className="rounded-3xl flex flex-col flex-1 min-h-0 overflow-hidden" style={CARD}>
      <div className="px-6 pt-4 flex-shrink-0">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold uppercase tracking-widest" style={{ color: DIM }}>Fila de espera</h2>
          {triage > 0 && <p className="text-lg" style={{ color: SOFT }}>{triage} na triagem</p>}
        </div>
        <Heads />
      </div>
      {inside.length > 0 && (
        <ul className="px-6 py-1 flex-shrink-0" style={{ background: 'rgba(52,211,153,0.08)', borderBottom: LINE }}>
          {inside.map(t => {
            const color = colorOf(t.specialty.id)
            return (
              <li key={t.id} className="py-2 flex items-center">
                <span className="flex items-center flex-shrink-0" style={{ width: SENHA_W }}>
                  <span className="w-3 h-3 rounded-full mr-3 flex-shrink-0 animate-pulse" style={{ background: color }} />
                  <span className="text-3xl font-black">{t.number}</span>
                </span>
                <span className="flex-1 min-w-0 truncate text-3xl" style={{ color: '#e2e8f0' }}>{t.name || '—'}</span>
                <span className="flex-shrink-0 ml-3 text-right" style={{ width: AREA_W }}>
                  <span className="inline-block max-w-full truncate text-2xl font-bold px-3 py-0.5 rounded-lg" style={{ color, background: `${color}1f` }}>{t.office}</span>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      {waiting.length === 0 ? (
        <div className="flex-1 flex items-center justify-center"><p className="text-2xl font-semibold" style={{ color: DIM }}>Ninguém em espera</p></div>
      ) : (
        <ul ref={scroll} className="px-6 py-1 overflow-hidden min-h-0 flex-1">
          {waiting.map(t => {
            const color = colorOf(t.specialty.id)
            return (
              <li key={t.id} className="py-3 flex items-center" style={{ borderBottom: LINE }}>
                <span className="flex items-center flex-shrink-0" style={{ width: SENHA_W }}>
                  <span className="w-3 h-3 rounded-full mr-3 flex-shrink-0" style={{ background: color }} />
                  <span className="text-3xl font-bold">{t.number}</span>
                </span>
                <span className="flex-1 min-w-0 truncate text-3xl" style={{ color: '#cbd5e1' }}>{t.name || '—'}</span>
                <span className="flex-shrink-0 ml-3 text-right truncate text-2xl font-semibold" style={{ width: AREA_W, color }}>{t.specialty.name}</span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

// Colunas das listas: Senha | Paciente | Área
const SENHA_W = '12rem'
const AREA_W = '13rem'
const SMALL_SENHA = '9.5rem'
const SMALL_AREA = '10rem'

function Heads({ senha = SENHA_W, area = AREA_W }) {
  return (
    <div className="flex items-center pt-2 pb-1 text-sm font-bold uppercase tracking-widest" style={{ color: DIM, borderBottom: LINE }}>
      <span className="flex-shrink-0" style={{ width: senha }}>Senha</span>
      <span className="flex-1 min-w-0">Paciente</span>
      <span className="flex-shrink-0 text-right ml-3" style={{ width: area }}>Área</span>
    </div>
  )
}

/** Rodapé com avisos úteis, um de cada vez. */
function Hints() {
  const host = window.location.host
  const hints = [
    `📱 Tire a senha pelo telemóvel em ${host}`,
    '🔊 O seu número aparece neste ecrã e é chamado em voz alta',
    '✅ Ao chegar, confirme a chegada para entrar na fila',
    '⏰ Quem falta duas vezes à chamada sai da fila',
  ]
  const now = useNow(9000)
  const i = Math.floor(now.getTime() / 9000) % hints.length
  return (
    <footer className="flex-shrink-0 flex items-center justify-center px-8 py-3" style={{ background: '#0b1220', borderTop: LINE }}>
      <p key={i} className="text-2xl font-semibold animate-fade-in truncate" style={{ color: '#cbd5e1' }}>{hints[i]}</p>
    </footer>
  )
}

function Clock() {
  const now = useNow(1000)
  const date = now.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    <div className="text-right">
      <p className="text-4xl font-black leading-none tabular-nums">{now.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}
        <span className="text-2xl ml-1" style={{ color: DIM }}>{String(now.getSeconds()).padStart(2, '0')}</span></p>
      <p className="text-lg mt-1" style={{ color: SOFT }}>{date.charAt(0).toUpperCase() + date.slice(1)}</p>
    </div>
  )
}
