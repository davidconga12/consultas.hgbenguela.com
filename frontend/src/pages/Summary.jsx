import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useLive } from '../hooks/useLive'
import { getStatistics, getTickets } from '../services/api'
import { Card, Chip, Empty, ErrorBox, Field, Kpi, Live, Spinner, inputCls } from '../components/ui'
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
  const now = week.data?.days.find(d => d.day === today)
  const n = key => week.data ? (now?.[key] ?? 0) : '—'

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-gray-500 first-letter:uppercase">{new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1 className="text-2xl font-bold text-gray-800">{greeting()}, {user?.name?.split(' ')[0]} 👋</h1>
        <Live at={week.updatedAt} />
      </div>
      {week.error && <ErrorBox>Não foi possível actualizar os números. Verifique a ligação.</ErrorBox>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi label="Senhas hoje"          value={n('issued')}   icon="🎫" tone="bg-sky-50"     accent="bg-sky-500" />
        <Kpi label="Em espera agora"      value={queue.data?.length ?? '—'} icon="🪑" tone="bg-amber-50" accent="bg-amber-500" />
        <Kpi label="Atendidos hoje"       value={n('attended')} icon="✅" tone="bg-emerald-50" accent="bg-emerald-500" />
        <Kpi label="Espera média hoje"    value={duration(now?.avg_wait)} icon="🕒" tone="bg-violet-50" accent="bg-violet-500" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card title="Últimos 7 dias" className="lg:col-span-2">{week.data ? <WeekChart days={week.data.days} /> : <Spinner />}</Card>
        <Card title="Prioridade de quem espera">{queue.data ? <TriageBars tickets={queue.data} /> : <Spinner />}</Card>
      </div>

      <Period today={today} />
    </div>
  )
}

// Senhas e atendidos por dia (os dias sem senhas também aparecem, a zero)
function WeekChart({ days }) {
  const data = [6, 5, 4, 3, 2, 1, 0].map(daysAgo).map(day => ({ issued: 0, attended: 0, ...days.find(d => d.day === day), day }))
  const max = Math.max(1, ...data.map(d => d.issued))
  return (
    <>
      <div className="flex items-end gap-2 sm:gap-4 h-44">
        {data.map(d => (
          <div key={d.day} className="flex-1 min-w-0 h-full flex flex-col">
            <div className="flex items-end justify-center gap-1 flex-1">
              <Bar value={d.issued} max={max} cls="bg-sky-500" title={`${d.issued} senhas`} />
              <Bar value={d.attended} max={max} cls="bg-emerald-500" title={`${d.attended} atendidos`} />
            </div>
            <p className="text-xs text-gray-500 text-center mt-1.5 truncate">
              {new Date(`${d.day}T12:00`).toLocaleDateString('pt-PT', { weekday: 'short' }).replace('.', '')} {Number(d.day.slice(8))}
            </p>
          </div>
        ))}
      </div>
      <div className="flex gap-4 mt-3 text-xs text-gray-600">
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-sky-500" />Senhas</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />Atendidos</span>
      </div>
    </>
  )
}

function Bar({ value, max, cls, title }) {
  return (
    <div className="w-full max-w-[20px] flex flex-col items-center justify-end h-full" title={title}>
      {value > 0 && <span className="text-[11px] text-gray-600 tabular-nums mb-0.5">{value}</span>}
      <div className={`w-full rounded-t-md ${cls}`} style={{ height: value ? `${Math.max(4, (value / max) * 85)}%` : 0 }} />
    </div>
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
      <div className="flex flex-wrap items-end gap-2">
        {PRESETS.map(([n, l]) => (
          <Chip key={n} on={from === daysAgo(n) && to === today} onClick={() => { setFrom(daysAgo(n)); setTo(today) }}>{l}</Chip>
        ))}
        <Field label="De" className="sm:ml-auto"><input type="date" max={today} className={inputCls} value={from} onChange={e => setFrom(e.target.value)} /></Field>
        <Field label="Até"><input type="date" max={today} className={inputCls} value={to} onChange={e => setTo(e.target.value)} /></Field>
      </div>
      {!valid && <ErrorBox>Escolha as duas datas, com a inicial antes da final.</ErrorBox>}
      {error && <ErrorBox>Não foi possível actualizar os números. Verifique a ligação.</ErrorBox>}
      {data && <Table title="Por especialidade" first="Especialidade" rows={data.specialties} name={r => r.name} total={data.total} />}
      {data && <Doctors rows={data.doctors} />}
      {data?.days.length > 1 && (
        <Table title="Por dia" first="Dia" rows={data.days} name={r => new Date(`${r.day}T12:00`).toLocaleDateString('pt-PT')} />
      )}
    </section>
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
