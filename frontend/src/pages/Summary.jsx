import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useLive } from '../hooks/useLive'
import { getStatistics, getTickets } from '../services/api'
import { Card, Empty, ErrorBox, Field, Spinner, inputCls } from '../components/ui'
import { NO_TRIAGE, TRIAGE, duration, triageOf } from '../utils/triage'

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d) }
const COLUMNS = [
  ['issued', 'Senhas'], ['triage', 'Na triagem'], ['waiting', 'Em espera'], ['in_office', 'No consultório'],
  ['attended', 'Atendidos'], ['missed', 'Faltaram'], ['reserved', 'Por chegar'], ['avg_wait', 'Espera média'], ['avg_consult', 'Consulta média'],
]
const cell = (row, key) => key.startsWith('avg') ? duration(row[key]) : row[key]

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia' : h < 19 ? 'Boa tarde' : 'Boa noite'
}

export default function Summary() {
  const { user } = useAuth()
  const today = iso(new Date())
  const week = useLive(() => getStatistics({ from: daysAgo(6), to: today }), [today])
  const queue = useLive(() => getTickets({ status: 'triagem,espera' }))
  const day = d => week.data ? { issued: 0, attended: 0, missed: 0, in_office: 0, ...week.data.days.find(x => x.day === d) } : null
  const now = day(today), before = day(daysAgo(1))
  const waiting = queue.data?.filter(t => t.status === 'espera').length
  const triage = queue.data?.filter(t => t.status === 'triagem').length

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-sky-600 via-sky-700 to-indigo-800 text-white px-6 py-6 sm:px-8 shadow-lg">
        <span aria-hidden="true" className="absolute -right-16 -top-20 w-72 h-72 rounded-full bg-white/10" />
        <span aria-hidden="true" className="absolute right-40 -bottom-24 w-56 h-56 rounded-full bg-white/5" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-sm text-sky-100 first-letter:uppercase">{new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            <h1 className="text-2xl sm:text-3xl font-bold mt-1">{greeting()}, {user?.name?.split(' ')[0]} 👋</h1>
            <p className="text-xs text-sky-100 flex items-center gap-1.5 mt-2">
              <span className={`w-2 h-2 rounded-full ${week.updatedAt ? 'bg-emerald-300 animate-pulse' : 'bg-white/40'}`} />
              {week.updatedAt ? `Em tempo real · actualizado às ${week.updatedAt.toLocaleTimeString('pt-PT')}` : 'A ligar…'}
            </p>
          </div>
          <div className="flex gap-2 sm:gap-3">
            <Now label="Na triagem" value={triage} />
            <Now label="Em espera" value={waiting} />
            <Now label="No consultório" value={now?.in_office} />
          </div>
        </div>
      </section>
      {week.error && <ErrorBox>Não foi possível actualizar os números. Verifique a ligação.</ErrorBox>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Trend label="Senhas hoje"      value={now?.issued}   prev={before?.issued}   icon="🎫" tone="bg-sky-50" />
        <Trend label="Atendidos hoje"   value={now?.attended} prev={before?.attended} icon="✅" tone="bg-emerald-50" />
        <Trend label="Faltaram hoje"    value={now?.missed}   prev={before?.missed}   icon="🚫" tone="bg-rose-50" lowerIsBetter />
        <Trend label="Espera média hoje" value={now?.avg_wait} prev={before?.avg_wait} icon="🕒" tone="bg-violet-50" lowerIsBetter show={duration} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card title="Senhas e atendidos, últimos 7 dias" className="lg:col-span-2">{week.data ? <WeekChart days={week.data.days} today={today} /> : <Spinner />}</Card>
        <Card title="Prioridade de quem espera">{queue.data ? <TriageBars tickets={queue.data} /> : <Spinner />}</Card>
      </div>
      <Card title="Fila agora, por especialidade">{queue.data ? <QueueBySpecialty tickets={queue.data} /> : <Spinner />}</Card>

      <Period today={today} />
    </div>
  )
}

function Now({ label, value }) {
  return (
    <div className="min-w-[88px] rounded-2xl bg-white/10 ring-1 ring-white/15 px-4 py-3 text-center backdrop-blur-sm">
      <p className="text-3xl font-bold tabular-nums leading-none">{value ?? '—'}</p>
      <p className="text-[11px] text-sky-100 mt-1.5 whitespace-nowrap">{label}</p>
    </div>
  )
}

/** Número de hoje e a diferença para ontem (verde quando melhora, vermelho quando piora). */
function Trend({ label, value, prev, icon, tone, lowerIsBetter, show = v => v }) {
  const diff = value != null && prev != null ? value - prev : null
  const good = diff !== null && (lowerIsBetter ? diff < 0 : diff > 0)
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 px-4 sm:px-5 py-4">
      <div className="flex items-center justify-between gap-2">
        <span className={`w-10 h-10 rounded-xl flex items-center justify-center text-xl ${tone}`} aria-hidden="true">{icon}</span>
        {diff !== null && diff !== 0 && (
          <span className={`text-xs font-semibold rounded-full px-2 py-0.5 tabular-nums ${good ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}
            title="Diferença para ontem">{diff > 0 ? '▲' : '▼'} {show(Math.abs(diff))}</span>
        )}
      </div>
      <p className="text-2xl sm:text-3xl font-bold text-gray-800 leading-none tabular-nums mt-3 whitespace-nowrap">{value == null ? '—' : show(value)}</p>
      <p className="text-xs font-medium text-gray-500 mt-1.5">{label}{prev != null && <span className="text-gray-400"> · ontem {show(prev)}</span>}</p>
    </div>
  )
}

// Senhas e atendidos por dia (os dias sem senhas também aparecem, a zero)
function WeekChart({ days, today }) {
  const data = [6, 5, 4, 3, 2, 1, 0].map(daysAgo).map(day => ({ issued: 0, attended: 0, ...days.find(d => d.day === day), day }))
  const top = Math.max(4, ...data.map(d => d.issued))
  const step = Math.ceil(top / 4)
  const max = step * 4
  return (
    <>
      <div className="relative h-52 pl-7">
        {[0, 1, 2, 3, 4].map(k => (
          <div key={k} className="absolute left-7 right-0 border-t border-gray-100" style={{ bottom: `${(k / 4) * 88}%` }}>
            <span className="absolute -left-7 -top-2 w-5 text-right text-[10px] text-gray-400 tabular-nums">{k * step}</span>
          </div>
        ))}
        <div className="relative flex items-end gap-2 sm:gap-4 h-full">
          {data.map(d => (
            <div key={d.day} className="group relative flex-1 min-w-0 h-full flex flex-col">
              <div className="flex items-end justify-center gap-[2px] flex-1 rounded-lg group-hover:bg-sky-50/70 transition-colors">
                <Bar value={d.issued} max={max} cls="bg-sky-500" />
                <Bar value={d.attended} max={max} cls="bg-emerald-500" />
              </div>
              <span role="tooltip" className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-2 -translate-y-full z-10 hidden group-hover:block whitespace-nowrap rounded-lg bg-gray-900 text-white text-xs px-2.5 py-1.5 shadow-lg">
                {d.issued} senhas · {d.attended} atendidos
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="flex gap-2 sm:gap-4 pl-7 mt-1.5">
        {data.map(d => (
          <p key={d.day} className={`flex-1 min-w-0 text-xs text-center truncate ${d.day === today ? 'font-bold text-sky-700' : 'text-gray-500'}`}>
            {d.day === today ? 'Hoje' : `${new Date(`${d.day}T12:00`).toLocaleDateString('pt-PT', { weekday: 'short' }).replace('.', '').slice(0, 3)} ${Number(d.day.slice(8))}`}
          </p>
        ))}
      </div>
      <div className="flex gap-4 mt-3 text-xs text-gray-600">
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-sky-500" />Senhas</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />Atendidos</span>
      </div>
    </>
  )
}

function Bar({ value, max, cls }) {
  return (
    <div className="w-full max-w-[18px] flex flex-col items-center justify-end h-full">
      {value > 0 && <span className="text-[11px] text-gray-600 tabular-nums mb-0.5">{value}</span>}
      <div className={`w-full rounded-t ${cls}`} style={{ height: value ? `${Math.max(3, (value / max) * 88)}%` : 0 }} />
    </div>
  )
}

// Quem está na triagem e em espera, por especialidade, agora
function QueueBySpecialty({ tickets }) {
  const rows = Object.values(tickets.reduce((acc, t) => {
    const r = acc[t.specialty.id] ??= { ...t.specialty, triagem: 0, espera: 0 }
    r[t.status]++
    return acc
  }, {})).sort((a, b) => (b.triagem + b.espera) - (a.triagem + a.espera))
  if (rows.length === 0) return <Empty icon="🪑">Ninguém à espera neste momento.</Empty>
  const max = Math.max(1, ...rows.map(r => r.triagem + r.espera))
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-x-8 gap-y-3">
        {rows.map(r => (
          <div key={r.id} className="flex items-center gap-3">
            <span className="w-28 text-sm text-gray-700 font-medium truncate" title={r.name}>{r.name}</span>
            <div className="flex-1 flex h-3 gap-[2px]" title={`${r.espera} em espera · ${r.triagem} na triagem`}>
              {r.espera > 0 && <div className="h-full bg-sky-500 rounded-l-full last:rounded-r-full" style={{ width: `${(r.espera / max) * 100}%` }} />}
              {r.triagem > 0 && <div className="h-full bg-sky-200 rounded-r-full first:rounded-l-full" style={{ width: `${(r.triagem / max) * 100}%` }} />}
            </div>
            <span className="w-8 text-right text-sm font-semibold text-gray-700 tabular-nums">{r.espera + r.triagem}</span>
          </div>
        ))}
      </div>
      <div className="flex gap-4 mt-4 text-xs text-gray-600">
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-sky-500" />Em espera</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-sky-200" />Na triagem</span>
      </div>
    </>
  )
}

function TriageBars({ tickets }) {
  const levels = [...TRIAGE, NO_TRIAGE].map(t => ({ ...t, count: tickets.filter(x => triageOf(x).key === t.key).length }))
  const max = Math.max(1, ...levels.map(l => l.count))
  return (
    <div className="space-y-3.5">
      {levels.map(l => (
        <div key={l.key || 'none'} className="flex items-center gap-3">
          <span className="w-24 text-xs text-gray-600 truncate">{l.label}</span>
          <div className="flex-1 h-3 bg-gray-100 rounded-full overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${(l.count / max) * 100}%`, background: l.hex }} />
          </div>
          <span className="w-6 text-right text-xs font-semibold text-gray-700 tabular-nums">{l.count}</span>
        </div>
      ))}
    </div>
  )
}

const PRESETS = [[0, 'Hoje'], [6, '7 dias'], [29, '30 dias']]

function Period({ today }) {
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const valid = from && to && from <= to
  const { data, error } = useLive(() => valid ? getStatistics({ from, to }) : Promise.resolve({ data: null }), [from, to])

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-800">Relatório do período</h2>
          <div className="inline-flex mt-2 rounded-xl bg-gray-100 p-1" role="group" aria-label="Período">
            {PRESETS.map(([n, l]) => {
              const on = from === daysAgo(n) && to === today
              return <button key={n} type="button" aria-pressed={on} onClick={() => { setFrom(daysAgo(n)); setTo(today) }}
                className={`px-4 min-h-[36px] rounded-lg text-sm font-medium transition-colors ${on ? 'bg-white text-sky-700 shadow-sm' : 'text-gray-600 hover:text-gray-800'}`}>{l}</button>
            })}
          </div>
        </div>
        <Field label="De" className="sm:ml-auto"><input type="date" max={today} className={inputCls} value={from} onChange={e => setFrom(e.target.value)} /></Field>
        <Field label="Até"><input type="date" max={today} className={inputCls} value={to} onChange={e => setTo(e.target.value)} /></Field>
      </div>
      {!valid && <ErrorBox>Escolha as duas datas, com a inicial antes da final.</ErrorBox>}
      {error && <ErrorBox>Não foi possível actualizar os números. Verifique a ligação.</ErrorBox>}
      {data && <Totals total={data.total} />}
      {data && <Table title="Por especialidade" first="Especialidade" rows={data.specialties} name={r => r.name} total={data.total} />}
      {data && <Doctors rows={data.doctors} />}
      {data?.days.length > 1 && (
        <Table title="Por dia" first="Dia" rows={data.days} name={r => new Date(`${r.day}T12:00`).toLocaleDateString('pt-PT')} />
      )}
    </section>
  )
}

function Totals({ total }) {
  const pct = (a, b) => b ? `${Math.round((a / b) * 100)}%` : '—'
  const tiles = [
    ['Senhas', total.issued, null],
    ['Atendidos', total.attended, pct(total.attended, total.issued) + ' das senhas'],
    ['Faltaram', total.missed, pct(total.missed, total.issued) + ' das senhas'],
    ['Espera média', duration(total.avg_wait), 'da chegada à chamada'],
    ['Consulta média', duration(total.avg_consult), 'dentro do consultório'],
  ]
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {tiles.map(([l, v, sub]) => (
        <div key={l} className="bg-white rounded-2xl border border-gray-100 shadow-sm px-4 py-3 last:col-span-2 sm:last:col-span-1">
          <p className="text-xs font-medium text-gray-500">{l}</p>
          <p className="text-2xl font-bold text-gray-800 tabular-nums mt-1">{v ?? 0}</p>
          {sub && <p className="text-[11px] text-gray-400 mt-0.5">{sub}</p>}
        </div>
      ))}
    </div>
  )
}

const DOCTOR_COLUMNS = [['attended', 'Atendidos'], ['per_day', 'Por dia'], ['avg_consult', 'Consulta média'], ['returns', 'Nova consulta'], ['referred', 'Encaminhados'], ['missed', 'Doentes que faltaram']]

function Doctors({ rows }) {
  const max = Math.max(1, ...rows.map(r => r.attended))
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <h2 className="font-semibold text-gray-700 px-5 py-4">Por médico</h2>
      {rows.length === 0 ? <Empty icon="🩺">Nenhum médico chamou doentes neste período.</Empty> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                <th className="text-left pl-5 pr-4 py-3">Médico</th>
                {DOCTOR_COLUMNS.map(([k, l]) => <th key={k} className="text-right py-3 px-4 whitespace-nowrap">{l}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 tabular-nums text-gray-600">
              {rows.map(r => (
                <tr key={r.id} className="hover:bg-sky-50/60">
                  <td className="pl-5 pr-4 py-3 font-semibold text-gray-800 whitespace-nowrap">
                    {r.name}
                    <span className="block h-1.5 mt-1.5 rounded-full bg-gray-100 overflow-hidden w-32"><span className="block h-full bg-emerald-500 rounded-full" style={{ width: `${(r.attended / max) * 100}%` }} /></span>
                  </td>
                  {DOCTOR_COLUMNS.map(([k]) => <td key={k} className="text-right px-4 whitespace-nowrap">{k === 'avg_consult' ? duration(r[k]) : r[k]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Table({ title, first, rows, name, total }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <h2 className="font-semibold text-gray-700 px-5 py-4">{title}</h2>
      {rows.length === 0 ? <Empty icon="🎫">Sem senhas neste período.</Empty> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                <th className="text-left pl-5 pr-4 py-3">{first}</th>
                {COLUMNS.map(([k, l]) => <th key={k} className="text-right py-3 px-4 whitespace-nowrap">{l}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 tabular-nums text-gray-600">
              {rows.map(r => (
                <tr key={r.id ?? r.day} className="hover:bg-sky-50/60">
                  <td className="pl-5 pr-4 py-3 font-semibold text-gray-800 whitespace-nowrap">{name(r)}</td>
                  {COLUMNS.map(([k]) => <td key={k} className="text-right px-4 whitespace-nowrap">{cell(r, k)}</td>)}
                </tr>
              ))}
            </tbody>
            {total && rows.length > 1 && (
              <tfoot className="border-t-2 border-gray-200 font-bold tabular-nums text-gray-800">
                <tr>
                  <td className="pl-5 pr-4 py-3">Total</td>
                  {COLUMNS.map(([k]) => <td key={k} className="text-right px-4 whitespace-nowrap">{cell(total, k)}</td>)}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </div>
  )
}
