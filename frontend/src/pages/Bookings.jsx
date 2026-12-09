import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useConfig } from '../context/ConfigContext'
import { useToast } from '../context/ToastContext'
import { useConfirm } from '../hooks/useConfirm'
import { useLive } from '../hooks/useLive'
import { getBookings, moveBooking, ticketAction, errorMessage } from '../services/api'
import { Button, Card, Chip, Empty, ErrorBox, Modal, PageTitle, Spinner, TicketRow } from '../components/ui'
import { SpecialtyDays } from '../components/DayPicker'
import SpecialtyFilter from '../components/SpecialtyFilter'
import { longDay, shortDay } from '../utils/days'
import { printTicket } from '../utils/printTicket'

/** Consultas marcadas para os próximos dias: ver, mudar de dia e anular. */
export default function Bookings() {
  const { hospitalName, hospitalSubtitle, specialties } = useConfig()
  const [params, setParams] = useSearchParams()      // /marcacoes?dia=2026-12-11
  const [filter, setFilter] = useState('')
  const [moving, setMoving] = useState(null)
  const chosen = params.get('dia')
  const { data, error, reload, updatedAt } = useLive(() => getBookings({ ...(chosen && { day: chosen }), ...(filter && { specialty_id: filter }) }), [chosen, filter])
  const { add } = useToast()
  const confirm = useConfirm()
  const open = day => setParams(day ? { dia: day } : {}, { replace: true })
  const nameOf = id => specialties.find(s => s.id === id)?.name ?? 'Especialidade'
  const closed = data?.days.filter(d => d.closed.length > 0) ?? []

  async function cancel(t) {
    if (!(await confirm({ title: 'Anular esta marcação?', message: `${t.patient.name} perde a consulta de ${t.specialty.name} de ${longDay(t.day)}.`, confirmLabel: 'Anular marcação', cancelLabel: 'Voltar', tone: 'danger' }))) return
    try {
      await ticketAction(t.id, 'cancel')
      add({ type: 'success', title: 'Marcação anulada' })
    } catch (err) {
      add({ type: 'error', title: errorMessage(err) })
    }
    reload()
  }

  return (
    <>
      <PageTitle live={updatedAt} action={<SpecialtyFilter value={filter} onChange={setFilter} />}>Marcações</PageTitle>
      {error && <ErrorBox>Sem ligação ao servidor. A lista pode estar desactualizada.</ErrorBox>}
      {!data && !error && <Spinner />}
      {closed.length > 0 && (
        <div role="alert" className="rounded-2xl bg-amber-50 border-2 border-amber-300 px-5 py-4 mb-5 text-amber-950">
          <p className="font-bold">Há marcações em dias que ficaram sem consultas</p>
          <ul className="mt-2 space-y-1 text-sm">
            {closed.map(d => <li key={d.day}><button type="button" className="underline font-semibold min-h-[32px]" onClick={() => open(d.day)}>{shortDay(d.day)}</button>: {d.closed.map(nameOf).join(', ')}</li>)}
          </ul>
          <p className="text-sm mt-2">Mude-as de dia e avise os pacientes.</p>
        </div>
      )}
      {data && data.days.length === 0 && <Card><Empty icon="📅">Não há consultas marcadas. Marcam-se na <Link to="/recepcao" className="text-sky-700 underline">Recepção</Link>, escolhendo “Outro dia”.</Empty></Card>}
      {data && data.days.length > 0 && (
        <>
          <div className="flex gap-2 overflow-x-auto pb-3 mb-2">
            {data.days.map(d => (
              <Chip key={d.day} on={d.day === data.day} onClick={() => open(d.day)} className="whitespace-nowrap">
                {d.closed.length > 0 && '⚠ '}{shortDay(d.day)} <strong className="ml-1">{d.count}</strong>
              </Chip>
            ))}
          </div>
          <Card title={<span className="inline-block first-letter:uppercase">{longDay(data.day)}</span>} count={data.tickets.length}>
            {data.tickets.length === 0 && <Empty>Não há marcações neste dia.</Empty>}
            <ul className="divide-y divide-gray-100">
              {data.tickets.map(t => (
                <TicketRow key={t.id} ticket={t} showTriage={false} showWait={false}>
                  {t.patient.phone && <a href={`tel:${t.patient.phone}`} className="text-sm font-semibold text-sky-800 whitespace-nowrap">{t.patient.phone}</a>}
                  <Button onClick={() => setMoving(t)}>Mudar de dia</Button>
                  <Button tone="plain" onClick={() => printTicket(t, hospitalName, hospitalSubtitle)}>Imprimir</Button>
                  <Button tone="danger" onClick={() => cancel(t)}>Anular</Button>
                </TicketRow>
              ))}
            </ul>
          </Card>
        </>
      )}
      {moving && <Move ticket={moving} onClose={() => setMoving(null)} onMoved={t => {
        setMoving(null)
        add({ type: 'success', title: `Marcada para ${longDay(t.day)}` })
        if (data.tickets.length === 1) open(null)
        reload()
      }} />}
    </>
  )
}

function Move({ ticket: t, onClose, onMoved }) {
  const [day, setDay] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const confirm = useConfirm()

  async function save(extra = false) {
    setBusy(true)
    setError('')
    try {
      onMoved((await moveBooking(t.id, { day, extra })).data)
      return
    } catch (err) {
      const data = err.response?.data
      if (data?.no_places) {
        if (await confirm({ title: 'Não há vagas', message: `${data.message} Quer marcar na mesma?`, confirmLabel: 'Marcar extra', cancelLabel: 'Voltar', tone: 'dark' })) return save(true)
      } else setError(errorMessage(err))
    }
    setBusy(false)
  }

  return (
    <Modal title="Mudar de dia" onClose={onClose}>
      <p className="font-semibold text-gray-900">{t.patient.name}</p>
      <p className="text-sm text-gray-600 mb-4">{t.specialty.name} · agora em {longDay(t.day)}</p>
      <SpecialtyDays specialtyId={t.specialty.id} skip={t.day} value={day} onChange={setDay} allowFull />
      <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 my-4">
        O paciente não recebe SMS da mudança. Avise-o{t.patient.phone ? <> pelo <a className="font-semibold underline" href={`tel:${t.patient.phone}`}>{t.patient.phone}</a></> : ', mas a ficha não tem telefone'}.
      </p>
      <ErrorBox>{error}</ErrorBox>
      <div className="flex gap-3">
        <Button tone="plain" onClick={onClose}>Cancelar</Button>
        <Button disabled={!day || busy} className="flex-1" onClick={() => save()}>{day ? `Mudar para ${shortDay(day)}` : 'Escolha o dia'}</Button>
      </div>
    </Modal>
  )
}
