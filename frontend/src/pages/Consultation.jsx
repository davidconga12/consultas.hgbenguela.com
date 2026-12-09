import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useConfig } from '../context/ConfigContext'
import { useToast } from '../context/ToastContext'
import { useConfirm } from '../hooks/useConfirm'
import { useLive } from '../hooks/useLive'
import { useMyOffice } from '../hooks/useMyOffice'
import { callNext, getTickets, ticketAction, errorMessage } from '../services/api'
import { Button, Card, Empty, ErrorBox, Field, PageTitle, Spinner, TicketRow, TriageBadge, inputCls } from '../components/ui'
import { SpecialtyDays } from '../components/DayPicker'
import { longDay } from '../utils/days'

export default function Consultation() {
  const { office } = useMyOffice()
  const { data: tickets, error, reload, updatedAt } = useLive(() => getTickets({ office: 'mine' }), [office?.id])
  const { add } = useToast()
  const confirm = useConfirm()
  const [busy, setBusy] = useState(false)

  const here = (tickets ?? []).filter(t => office && t.office?.id === office.id)
  const current = here.find(t => ['chamado', 'consulta'].includes(t.status))
  const waiting = (tickets ?? []).filter(t => t.status === 'espera')
  const done = here.filter(t => ['concluido', 'faltou'].includes(t.status))

  async function run(action, success) {
    setBusy(true)
    try {
      const { data } = await action()
      if (success) add({ type: 'success', title: success(data) })
    } catch (err) {
      add({ type: 'error', title: errorMessage(err), duration: 7000 })
    } finally {
      await reload()
      setBusy(false)
    }
  }

  async function absent() {
    if (!(await confirm({
      title: `${current.patient.name} não apareceu?`,
      message: current.absences > 0 ? 'É a 2.ª falta: a senha sai da fila.' : 'Volta à fila e é chamado mais tarde.',
      confirmLabel: 'Não apareceu', cancelLabel: 'Voltar', tone: 'dark',
    }))) return
    run(() => ticketAction(current.id, 'absent'))
  }

  if (!office) {
    return (
      <>
        <PageTitle>Consultório</PageTitle>
        <Card><Empty>Escolha o consultório no menu, em “Sem consultório · mudar”.</Empty></Card>
      </>
    )
  }

  return (
    <>
      <PageTitle live={updatedAt}>{office.name}</PageTitle>
      {error && <ErrorBox>Sem ligação ao servidor. A lista pode estar desactualizada.</ErrorBox>}
      <div className="space-y-5">
        {current
          ? <Current key={current.id} ticket={current} busy={busy} run={run} onAbsent={absent} />
          : (
            <Card>
              <div className="text-center py-8">
                <p className="text-5xl mb-3" aria-hidden="true">{waiting.length ? '📢' : '☕'}</p>
                <p className="text-gray-600 mb-4">
                  {waiting.length ? 'O sistema escolhe o paciente seguinte pela prioridade e pela hora.' : 'Não há pacientes em espera.'}
                </p>
                <Button disabled={busy || waiting.length === 0} className="!text-lg px-8 py-4"
                  onClick={() => run(callNext, t => `${t.number} chamado no painel`)}>Chamar seguinte</Button>
              </div>
            </Card>
          )}
        <Card title="Em espera" count={waiting.length}>
          {waiting.length === 0
            ? (tickets ? <Empty>Ninguém em espera.</Empty> : <Spinner />)
            : <ul className="divide-y divide-gray-100">{waiting.map(t => <TicketRow key={t.id} ticket={t} />)}</ul>}
        </Card>
        {done.length > 0 && (
          <Card title="Atendidos hoje" count={done.length}>
            <ul className="divide-y divide-gray-100">
              {done.map(t => (
                <li key={t.id} className="py-2.5 flex flex-wrap items-center gap-4 text-sm">
                  <span className="font-mono font-bold w-20">{t.number}</span>
                  <Link to={`/pacientes/${t.patient.id}`} className="flex-1 text-sky-800 font-medium hover:underline">{t.patient.name}</Link>
                  <span className="text-gray-600">{t.outcome_label ?? t.status_label}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  )
}

function Vital({ label, value, unit = '' }) {
  if (value === null || value === undefined) return null
  return <div><dt className="text-xs text-gray-600">{label}</dt><dd className="font-semibold text-gray-900">{value}{unit}</dd></div>
}

function Current({ ticket: t, busy, run, onAbsent }) {
  const { specialties } = useConfig()
  const [notes, setNotes] = useDraft(`notes_${t.id}`)
  const [outcome, setOutcome] = useState('alta')
  const [refer, setRefer] = useState('')
  const [returnDay, setReturnDay] = useState(null)
  const called = t.status === 'chamado'

  function finish(e) {
    e.preventDefault()
    run(async () => {
      const res = await ticketAction(t.id, 'finish', {
        outcome, clinical_notes: notes.trim() || null,
        refer_specialty_id: outcome === 'encaminhado' ? Number(refer) : null,
        return_day: outcome === 'retorno' ? returnDay : null,
      })
      setNotes('')
      return res
    }, d => d.referred ? `Encaminhado com a senha ${d.referred.number}` : d.return ? `Nova consulta marcada para ${longDay(d.return.day)}` : `Consulta ${d.number} concluída`)
  }

  return (
    <Card className="!border-sky-500 !border-2 !shadow-md">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-4xl font-black text-sky-900">{t.number}</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{t.patient.name}</p>
          <p className="text-sm text-gray-600">
            {[t.patient.age !== null && `${t.patient.age} anos`, t.specialty.name, t.priority_label].filter(Boolean).join(' · ')}
          </p>
          <div className="mt-2 flex items-center gap-3">
            <TriageBadge ticket={t} />
            <Link to={`/pacientes/${t.patient.id}`} className="text-sm text-sky-800 font-medium underline">Abrir ficha e histórico</Link>
          </div>
        </div>
        {called && (
          <div className="flex flex-wrap gap-2">
            <Button tone="plain" disabled={busy} onClick={() => run(() => ticketAction(t.id, 'recall'), () => `${t.number} chamado de novo`)}>Chamar de novo</Button>
            <Button tone="plain" disabled={busy} onClick={onAbsent}>Não apareceu</Button>
            <Button disabled={busy} onClick={() => run(() => ticketAction(t.id, 'start'))}>Iniciar consulta</Button>
          </div>
        )}
      </div>
      {t.patient.allergies && <p className="mt-4 text-sm font-medium text-red-800 bg-red-50 rounded-xl px-3 py-2">Alergias: {t.patient.allergies}</p>}
      {t.complaint && <p className="mt-4 text-gray-900"><span className="text-sm text-gray-600">Queixa: </span>{t.complaint}</p>}
      <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
        <Vital label="Pressão arterial" value={t.blood_pressure} />
        <Vital label="Temperatura" value={t.temperature} unit=" °C" />
        <Vital label="Pulso" value={t.heart_rate} unit=" bpm" />
        <Vital label="Saturação" value={t.spo2} unit="%" />
        <Vital label="Peso" value={t.weight} unit=" kg" />
      </dl>
      {!called && (
        <form onSubmit={finish} className="mt-5 pt-5 border-t border-gray-200 space-y-4">
          <Field label="Notas da consulta" hint="Só médicos, enfermagem e administradores as vêem.">
            <textarea rows={5} maxLength={10000} className={inputCls} value={notes} onChange={e => setNotes(e.target.value)} />
          </Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="No fim">
              <select className={inputCls} value={outcome} onChange={e => setOutcome(e.target.value)}>
                <option value="alta">Alta</option>
                <option value="retorno">Precisa de nova consulta</option>
                <option value="encaminhado">Encaminhar para outra especialidade</option>
              </select>
            </Field>
            {outcome === 'encaminhado' && (
              <Field label="Encaminhar para">
                <select required className={inputCls} value={refer} onChange={e => setRefer(e.target.value)}>
                  <option value="">Escolher…</option>
                  {specialties.filter(s => s.active && s.id !== t.specialty.id).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </Field>
            )}
          </div>
          {outcome === 'retorno' && (
            <div className="max-w-md rounded-xl border border-gray-200 p-4">
              <p className="text-sm font-semibold text-gray-800">Marcar já a próxima consulta</p>
              <p className="text-sm text-gray-600 mb-2">{returnDay ? <>Fica para <strong>{longDay(returnDay)}</strong>. <button type="button" className="text-sky-700 font-semibold min-h-[32px]" onClick={() => setReturnDay(null)}>Não marcar</button></> : 'Se não escolher um dia, o paciente marca depois na recepção.'}</p>
              <SpecialtyDays specialtyId={t.specialty.id} value={returnDay} onChange={setReturnDay} />
            </div>
          )}
          <Button type="submit" disabled={busy}>Concluir consulta</Button>
        </form>
      )}
    </Card>
  )
}

/** Texto que sobrevive a abrir a ficha do paciente e voltar (só neste separador). */
function useDraft(key) {
  const [value, setValue] = useState(() => { try { return sessionStorage.getItem(key) ?? '' } catch { return '' } })
  const save = v => {
    setValue(v)
    try { if (v) sessionStorage.setItem(key, v); else sessionStorage.removeItem(key) } catch { /* sem armazenamento */ }
  }
  return [value, save]
}
