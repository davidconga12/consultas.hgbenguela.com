import { useEffect, useState } from 'react'
import { getSpecialtyDays, errorMessage } from '../services/api'
import { dateOf, longDay, shiftDay } from '../utils/days'
import { Empty, ErrorBox, Spinner } from './ui'

const monthOf = day => day.slice(0, 7)

/** Calendário com os dias de consulta. days: [{ day, places, note }]; só se escolhem os que têm lugar (ou todos, com allowFull). */
export default function DayPicker({ days, value, onChange, allowFull = false }) {
  const months = [...new Set(days.map(d => monthOf(d.day)))]
  const firstFree = days.find(d => d.places > 0 || allowFull) ?? days[0]
  const [picked, setPicked] = useState(null)
  const month = picked && months.includes(picked) ? picked : value && months.includes(monthOf(value)) ? monthOf(value) : firstFree && monthOf(firstFree.day)

  if (!days.length) return <Empty icon="📅">Não há dias de consulta nas próximas semanas.</Empty>

  const at = months.indexOf(month)
  const byDay = Object.fromEntries(days.map(d => [d.day, d]))
  const first = `${month}-01`
  const blanks = (dateOf(first).getDay() + 6) % 7
  const cells = []
  for (let d = first; monthOf(d) === month; d = shiftDay(d, 1)) cells.push(d)
  const arrow = 'w-11 h-11 rounded-full text-xl text-gray-700 enabled:hover:bg-gray-100 disabled:opacity-30'
  const note = value && byDay[value]?.note

  return (
    <div>
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Mês anterior" disabled={at <= 0} className={arrow} onClick={() => setPicked(months[at - 1])}>‹</button>
        <p className="font-semibold text-gray-800 first-letter:uppercase" aria-live="polite">{dateOf(first).toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' })}</p>
        <button type="button" aria-label="Mês seguinte" disabled={at >= months.length - 1} className={arrow} onClick={() => setPicked(months[at + 1])}>›</button>
      </div>
      <div className="grid grid-cols-7 gap-1 mt-1">
        {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((w, i) => <span key={i} aria-hidden="true" className="text-center text-xs font-semibold text-gray-500 py-1">{w}</span>)}
        {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
        {cells.map(day => {
          const d = byDay[day]
          const n = Number(day.slice(8))
          if (!d) return <span key={day} className="min-h-[48px] flex items-center justify-center text-sm text-gray-300">{n}</span>
          const on = day === value
          const full = d.places < 1
          return (
            <button key={day} type="button" disabled={full && !allowFull} aria-pressed={on} onClick={() => onChange(day)}
              aria-label={`${longDay(day)}, ${full ? 'sem lugares' : `${d.places} ${d.places === 1 ? 'lugar' : 'lugares'}`}`}
              className={`min-h-[48px] rounded-xl border flex flex-col items-center justify-center leading-tight ${on ? 'bg-sky-600 border-sky-600 text-white'
                : full ? 'bg-gray-50 border-gray-200 text-gray-500' : 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:border-emerald-500'}`}>
              <span className="font-bold">{n}</span>
              <span className="text-[11px]">{full ? 'cheio' : d.places}</span>
            </button>
          )
        })}
      </div>
      <p className="text-xs text-gray-600 mt-2">O número pequeno é quantos lugares ainda há nesse dia.</p>
      {note && <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 mt-2">{note}</p>}
    </div>
  )
}

/** O mesmo para a equipa: vai buscar os dias da especialidade, e deixa escolher um dia cheio (senha extra). */
export function SpecialtyDays({ specialtyId, skip, allowFull, ...props }) {
  const [loaded, setLoaded] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let gone = false
    setLoaded(null)
    setError('')
    getSpecialtyDays(specialtyId)
      .then(r => { if (!gone) setLoaded(r.data) })
      .catch(err => { if (!gone) setError(errorMessage(err)) })
    return () => { gone = true }
  }, [specialtyId])

  if (error) return <ErrorBox>{error}</ErrorBox>
  return loaded ? <DayPicker days={loaded.filter(d => d.day !== skip)} allowFull={allowFull} {...props} /> : <Spinner />
}
