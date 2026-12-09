import { useState } from 'react'
import { useToast } from '../context/ToastContext'
import { useLive } from '../hooks/useLive'
import { getTickets, ticketAction, triageTicket, errorMessage } from '../services/api'
import { Button, Card, Empty, ErrorBox, Field, Modal, PageTitle, Spinner, TicketRow, inputCls } from '../components/ui'
import SpecialtyFilter from '../components/SpecialtyFilter'
import { PRIORITY_REASONS, TRIAGE } from '../utils/triage'

export default function Triage() {
  const { data: tickets, error, reload, updatedAt } = useLive(() => getTickets({ status: 'triagem,espera' }))
  const { add } = useToast()
  const [filter, setFilter] = useState('')
  const [editing, setEditing] = useState(null)

  const shown = (tickets ?? []).filter(t => !filter || String(t.specialty.id) === filter)
  const pending = shown.filter(t => t.status === 'triagem')
  const done = shown.filter(t => t.status === 'espera')

  async function call(t) {
    try {
      await ticketAction(t.id, 'call-triage')
      add({ type: 'success', title: `${t.number} chamado no painel` })
    } catch (err) {
      add({ type: 'error', title: errorMessage(err) })
      reload()
    }
  }

  return (
    <>
      <PageTitle live={updatedAt} action={<SpecialtyFilter value={filter} onChange={setFilter} />}>Triagem</PageTitle>
      {error && <ErrorBox>Sem ligação ao servidor. A lista pode estar desactualizada.</ErrorBox>}
      <div className="space-y-5">
        <Card title="Aguardam triagem" count={pending.length}>
          {pending.length === 0 ? tickets ? <Empty icon="🌡️">Ninguém à espera de triagem.</Empty> : <Spinner /> : (
            <ul className="divide-y divide-gray-100">
              {pending.map(t => (
                <TicketRow key={t.id} ticket={t} showTriage={false}>
                  <Button tone="plain" onClick={() => call(t)}>Chamar no painel</Button>
                  <Button onClick={() => setEditing(t)}>Fazer triagem</Button>
                </TicketRow>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Em espera de consulta" count={done.length}>
          {done.length === 0 ? <Empty>Ninguém em espera.</Empty> : (
            <ul className="divide-y divide-gray-100">
              {done.map(t => (
                <TicketRow key={t.id} ticket={t}>
                  <Button tone="plain" onClick={() => setEditing(t)}>Rever triagem</Button>
                </TicketRow>
              ))}
            </ul>
          )}
        </Card>
      </div>
      {editing && <TriageForm ticket={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload() }} />}
    </>
  )
}

const VITALS = [
  ['blood_pressure', 'Pressão arterial', { placeholder: '120/80', maxLength: 15 }],
  ['temperature', 'Temperatura (°C)', { type: 'number', step: '0.1', min: 25, max: 45 }],
  ['heart_rate', 'Pulso (bpm)', { type: 'number', min: 20, max: 300 }],
  ['spo2', 'Saturação (%)', { type: 'number', min: 30, max: 100 }],
  ['weight', 'Peso (kg)', { type: 'number', step: '0.1', min: 0.3, max: 400 }],
]
const FIELDS = ['triage_priority', 'priority_reason', 'complaint', ...VITALS.map(v => v[0])]

function TriageForm({ ticket, onClose, onSaved }) {
  const [form, setForm] = useState(() => Object.fromEntries(FIELDS.map(k => [k, ticket[k] ?? ''])))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    if (!form.triage_priority) return setError('Escolha a prioridade.')
    setSaving(true)
    setError('')
    try {
      await triageTicket(ticket.id, Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === '' ? null : v])))
      onSaved()
    } catch (err) {
      setError(errorMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal wide title={`${ticket.number} · ${ticket.patient.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        {ticket.patient.allergies && <p className="text-sm font-medium text-red-800 bg-red-50 rounded-xl px-3 py-2">Alergias: {ticket.patient.allergies}</p>}
        <Field label="Queixa principal">
          <textarea rows={2} maxLength={1000} className={inputCls} value={form.complaint} onChange={set('complaint')} />
        </Field>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {VITALS.map(([key, label, props]) => (
            <Field key={key} label={label}><input className={inputCls} value={form[key]} onChange={set(key)} {...props} /></Field>
          ))}
          <Field label="Prioritário">
            <select className={inputCls} value={form.priority_reason} onChange={set('priority_reason')}>
              <option value="">Não</option>
              {PRIORITY_REASONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Field>
        </div>
        <fieldset>
          <legend className="text-sm font-medium text-gray-700 mb-2">Prioridade (Manchester)</legend>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {TRIAGE.map(t => {
              const on = form.triage_priority === t.key
              return (
                <label key={t.key} className="relative cursor-pointer rounded-xl px-2 py-3 text-center text-sm font-bold focus-within:ring-4 ring-sky-300"
                  style={{ background: t.hex, color: t.text, outline: on ? '4px solid #111827' : 'none', outlineOffset: 2 }}>
                  <input type="radio" name="triage" value={t.key} checked={on} onChange={set('triage_priority')} className="sr-only" />
                  {on && '✓ '}{t.label}
                </label>
              )
            })}
          </div>
        </fieldset>
        <ErrorBox>{error}</ErrorBox>
        <div className="flex gap-3">
          <Button tone="plain" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving} className="flex-1">{saving ? 'A gravar…' : 'Gravar e pôr em espera'}</Button>
        </div>
      </form>
    </Modal>
  )
}
