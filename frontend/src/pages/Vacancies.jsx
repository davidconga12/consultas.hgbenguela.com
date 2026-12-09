import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useLive } from '../hooks/useLive'
import { getVacancies, updateVacancy, errorMessage } from '../services/api'
import { Button, ErrorBox, Field, Modal, PageTitle, Spinner, inputCls } from '../components/ui'

const at = day => new Date(`${day}T12:00`)
const shift = (day, n) => { const d = at(day); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA') }
const short = day => at(day).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' }).replace('.', '')

/** Vagas por especialidade e por dia. Todos vêem; só o administrador muda. */
export default function Vacancies() {
  const { user } = useAuth()
  const [week, setWeek] = useState(null)       // null = a semana de hoje
  const { data, error, reload, updatedAt } = useLive(() => getVacancies(week ? { day: week } : {}), [week])
  const [editing, setEditing] = useState(null)
  const admin = user.role === 'admin'
  const thisWeek = data && data.today >= data.from && data.today <= shift(data.from, 6)

  return (
    <>
      <PageTitle live={updatedAt} action={data && (
        <div className="flex items-center gap-2">
          <Button tone="plain" aria-label="Semana anterior" onClick={() => setWeek(shift(data.from, -7))}>‹</Button>
          <span className="text-sm font-semibold text-gray-700 text-center min-w-[9.5rem]">{short(data.from)} a {short(shift(data.from, 6))}</span>
          <Button tone="plain" aria-label="Semana seguinte" onClick={() => setWeek(shift(data.from, 7))}>›</Button>
          {!thisWeek && <Button tone="plain" onClick={() => setWeek(null)}>Esta semana</Button>}
        </div>)}>Vagas</PageTitle>
      {error && <ErrorBox>Sem ligação ao servidor. Os números podem estar desactualizados.</ErrorBox>}
      {!data && !error && <Spinner />}
      {data && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm border-separate border-spacing-0">
            <thead>
              <tr className="bg-gray-50 text-gray-500">
                <th className="text-left text-xs font-semibold uppercase tracking-wide pl-5 pr-3 py-3 sticky left-0 bg-gray-50">Especialidade</th>
                {[0, 1, 2, 3, 4, 5, 6].map(i => {
                  const day = shift(data.from, i)
                  const now = day === data.today
                  return (
                    <th key={day} className="px-1.5 py-2 font-medium">
                      <span className={`inline-block rounded-xl px-2.5 py-1 ${now ? 'bg-sky-600 text-white' : ''}`}>
                        <span className="block text-xs capitalize">{at(day).toLocaleDateString('pt-PT', { weekday: 'short' }).replace('.', '')}</span>
                        <span className="block font-bold">{at(day).getDate()}</span>
                      </span>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {data.specialties.map(s => (
                <tr key={s.id}>
                  <td className="pl-5 pr-3 py-2 font-semibold text-gray-800 border-t border-gray-100 sticky left-0 bg-white">{s.name}</td>
                  {s.days.map(d => (
                    <td key={d.day} className="px-1.5 py-2 border-t border-gray-100">
                      <Cell d={d} past={d.day < data.today} label={`${s.name}, ${short(d.day)}`}
                        onClick={admin && d.day >= data.today ? () => setEditing({ specialty: s, day: d }) : undefined} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-sm text-gray-600 mt-4">
        Cada quadro mostra as vagas ocupadas (senhas e marcações) e as vagas do dia. O contorno azul marca um dia diferente do normal.
        {admin && ' Toque num dia para mudar as vagas. As vagas normais da semana mudam-se em Configurações, em cada especialidade.'}
      </p>
      {editing && <DayForm {...editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload() }} />}
    </>
  )
}

function Cell({ d, past, label, onClick }) {
  const full = d.places > 0 && d.taken >= d.places
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag {...(onClick && { type: 'button', onClick, 'aria-label': `${label}: ${d.taken} de ${d.places} vagas. Mudar` })} title={d.note ?? undefined}
      className={`w-full min-h-[64px] rounded-xl px-2 py-2 text-center border-2 ${d.changed ? 'border-sky-400' : 'border-transparent'} ${past ? 'opacity-60' : ''} ${
        d.places === 0 ? 'bg-gray-100 text-gray-500' : full ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-900'} ${onClick ? 'hover:border-sky-300' : ''}`}>
      {d.places === 0 && d.taken === 0
        ? <span className="block text-xs font-medium">Sem consultas</span>
        : <>
            <span className="block font-bold tabular-nums"><span className="text-lg">{d.taken}</span> / {d.places}</span>
            {d.places > 0 && (
              <span className="block h-1.5 rounded-full bg-black/10 overflow-hidden mt-1">
                <span className={`block h-full rounded-full ${full ? 'bg-red-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, (d.taken / d.places) * 100)}%` }} />
              </span>
            )}
          </>}
      {d.note && <span className="block text-xs mt-1 truncate max-w-[7rem] mx-auto">{d.note}</span>}
    </Tag>
  )
}

function DayForm({ specialty, day, onClose, onSaved }) {
  const [places, setPlaces] = useState(day.places)
  const [note, setNote] = useState(day.note ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function save(value) {
    setSaving(true)
    setError('')
    try {
      await updateVacancy({ specialty_id: specialty.id, day: day.day, places: value, note: value === null ? null : note.trim() || null })
      onSaved()
    } catch (err) {
      setError(errorMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal title={specialty.name} onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); save(Number(places)) }} className="space-y-4">
        <p className="text-gray-700 first-letter:uppercase">{at(day.day).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <Field label="Vagas neste dia" hint="0 = não há consultas">
          <input autoFocus required type="number" min={0} max={1000} className={`${inputCls} !text-lg`} value={places} onChange={e => setPlaces(e.target.value)} />
        </Field>
        <Field label="Motivo" hint="Os pacientes vêem-no na página das senhas">
          <input maxLength={120} placeholder="Ex.: Médico ausente" className={inputCls} value={note} onChange={e => setNote(e.target.value)} />
        </Field>
        {day.taken > Number(places) && (
          <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">
            Já {day.taken === 1 ? 'há 1 vaga ocupada' : `há ${day.taken} vagas ocupadas`} neste dia, e assim ficam. Mude as consultas marcadas para outro dia em <Link to={`/marcacoes?dia=${day.day}`} className="font-semibold underline">Marcações</Link>.
          </p>
        )}
        <ErrorBox>{error}</ErrorBox>
        <div className="flex gap-3">
          {day.changed && <Button tone="plain" disabled={saving} onClick={() => save(null)}>Voltar ao normal</Button>}
          <Button type="submit" disabled={saving} className="flex-1">Gravar</Button>
        </div>
      </form>
    </Modal>
  )
}
