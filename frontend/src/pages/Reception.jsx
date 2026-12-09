import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { useConfig } from '../context/ConfigContext'
import { useToast } from '../context/ToastContext'
import { useConfirm } from '../hooks/useConfirm'
import { useLive } from '../hooks/useLive'
import { createTicket, getPatients, getTickets, markBiSeen, ticketAction, errorMessage } from '../services/api'
import { Button, Card, Count, Empty, ErrorBox, Field, PageTitle, Spinner, TicketRow, inputCls } from '../components/ui'
import DuplicateWarning from '../components/DuplicateWarning'
import ScanCard from '../components/CardScanner'
import PatientForm from '../components/PatientForm'
import { SpecialtyDays } from '../components/DayPicker'
import SpecialtyFilter from '../components/SpecialtyFilter'
import { EMPTY_PATIENT, cleanPatient } from '../utils/patient'
import { parseCard } from '../utils/bi'
import { PRIORITY_REASONS } from '../utils/triage'
import { longDay, shortDay } from '../utils/days'
import { printTicket } from '../utils/printTicket'

const about = p => [p.age !== null && `${p.age} anos`, p.phone, p.bi, p.code].filter(Boolean).join(' · ')

export default function Reception() {
  const { data: tickets, error, reload, updatedAt } = useLive(() => getTickets({ status: 'marcado,reservado,triagem,espera,chamado,consulta,faltou' }))
  const { hospitalName, hospitalSubtitle } = useConfig()
  const { add } = useToast()
  const confirm = useConfirm()
  const [filter, setFilter] = useState('')

  const print = t => printTicket(t, hospitalName, hospitalSubtitle)
  const shown = (tickets ?? []).filter(t => !filter || String(t.specialty.id) === filter)
  const groups = [
    ['Com consulta marcada, por chegar', shown.filter(t => t.status === 'marcado')],
    ['Tiraram pela internet, por chegar', shown.filter(t => t.status === 'reservado')],
    ['Aguardam triagem', shown.filter(t => t.status === 'triagem')],
    ['Em espera', shown.filter(t => t.status === 'espera')],
    ['No consultório', shown.filter(t => ['chamado', 'consulta'].includes(t.status))],
    ['Faltaram à chamada', shown.filter(t => t.status === 'faltou')],
  ]

  async function act(t, action) {
    if (action === 'cancel' && !(await confirm({
      title: t.number ? `Anular a senha ${t.number}?` : 'Anular esta marcação?', message: `${t.patient.name} sai da fila de ${t.specialty.name}.`,
      confirmLabel: t.number ? 'Anular senha' : 'Anular marcação', cancelLabel: 'Voltar', tone: 'danger',
    }))) return
    try {
      const { data } = await ticketAction(t.id, action)
      if (action === 'arrive' && !t.number) print(data)   // a senha da consulta marcada sai agora
      add({ type: 'success', title: { cancel: t.number ? `Senha ${t.number} anulada` : 'Marcação anulada', arrive: `${data.number}: chegada confirmada`, requeue: `${t.number} voltou à fila` }[action] })
    } catch (err) {
      add({ type: 'error', title: errorMessage(err) })
    }
    reload()
  }

  async function seen(t) {
    try {
      await markBiSeen(t.patient.id)
      add({ type: 'success', title: `BI de ${t.patient.name} conferido` })
    } catch (err) {
      add({ type: 'error', title: errorMessage(err) })
    }
    reload()
  }

  return (
    <>
      <PageTitle live={updatedAt}>Recepção</PageTitle>
      <div className="grid xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] gap-5 items-start">
        <NewTicket onCreated={t => { reload(); print(t) }} onPrint={print} />
        <Card title="Senhas de hoje" action={<SpecialtyFilter value={filter} onChange={setFilter} />}>
          {error && <ErrorBox>Sem ligação ao servidor. A lista pode estar desactualizada.</ErrorBox>}
          {!tickets && !error && <Spinner />}
          {tickets && shown.length === 0 && <Empty icon="🎫">Ainda não há senhas. Procure ou registe um paciente para tirar a primeira.</Empty>}
          {groups.map(([title, list]) => list.length > 0 && (
            <div key={title} className="mb-5 last:mb-0">
              <h3 className="text-sm font-semibold text-gray-600 border-b border-gray-100 pb-2">{title}<Count>{list.length}</Count></h3>
              <ul className="divide-y divide-gray-100">
                {list.map(t => (
                  <TicketRow key={t.id} ticket={t} showTriage={t.status === 'espera'} showWait={!['marcado', 'reservado'].includes(t.status)}>
                    {t.office && <span className="text-sm text-sky-800 font-medium">{t.office.name}</span>}
                    {t.patient.check_bi && <Button tone="plain" onClick={() => seen(t)} title="A AGT não confirmou este BI: confira o documento do paciente">⚠ Vi o BI</Button>}
                    {['marcado', 'reservado'].includes(t.status)
                      ? <Button onClick={() => act(t, 'arrive')}>{t.number ? 'Chegou' : 'Chegou, dar senha'}</Button>
                      : <Button tone="plain" onClick={() => print(t)} aria-label={`Imprimir a senha ${t.number}`}>Imprimir</Button>}
                    {['marcado', 'reservado', 'triagem', 'espera'].includes(t.status) && <Button tone="danger" onClick={() => act(t, 'cancel')}>Anular</Button>}
                    {t.status === 'faltou' && <Button onClick={() => act(t, 'requeue')}>Voltar à fila</Button>}
                  </TicketRow>
                ))}
              </ul>
            </div>
          ))}
        </Card>
      </div>
    </>
  )
}

/** Procurar (ou registar) o paciente, escolher a especialidade, tirar a senha de hoje ou marcar outro dia. */
function NewTicket({ onCreated, onPrint }) {
  const { user } = useAuth()
  const { specialties } = useConfig()
  const [search, setSearch] = useState('')
  const [scanned, setScanned] = useState(null)      // cartão lido com a câmara
  const [found, setFound] = useState(null)
  const [patient, setPatient] = useState(null)      // já registado
  const [draft, setDraft] = useState(null)          // ficha nova
  const [specialtyId, setSpecialtyId] = useState('')
  const [priority, setPriority] = useState('')
  const [later, setLater] = useState(false)         // marcar para outro dia
  const [day, setDay] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [last, setLast] = useState(null)
  const [similar, setSimilar] = useState(null)      // fichas parecidas com a nova
  const confirm = useConfirm()

  useEffect(() => {
    const typed = parseCard(search)         // BI escrito, ou cartão lido com um leitor USB
    const card = typed && typed.bi === scanned?.bi ? scanned : typed
    const q = card?.bi ?? search.trim()
    let stale = false
    const t = setTimeout(() => {
      if (q.length < 2) return setFound(null)
      getPatients({ search: q })
        .then(r => {
          if (stale) return
          // BI sem ficha: passa logo ao registo, que se preenche sozinho
          if (card && r.data.data.length === 0) setDraft({ ...EMPTY_PATIENT, bi: card.bi, name: card.name, birth_date: card.birth_date, sex: card.sex, card_expires_at: card.expires_at })
          else setFound(r.data.data)
        })
        .catch(err => { if (!stale) setError(errorMessage(err)) })
    }, 300)
    return () => { stale = true; clearTimeout(t) }
  }, [search, scanned])

  function reset() {
    setSearch('')
    setScanned(null)
    setFound(null)
    setPatient(null)
    setDraft(null)
    setSpecialtyId('')
    setPriority('')
    setLater(false)
    setDay(null)
    setSimilar(null)
    setError('')
  }

  // answers: o que a recepção já confirmou (duplicate_ok, extra)
  async function submit(e, answers = {}, who = patient) {
    e?.preventDefault()
    setSaving(true)
    setError('')
    try {
      const { data } = await createTicket({
        specialty_id: Number(specialtyId), ...(later && { day }), priority_reason: priority || null,
        ...(who ? { patient_id: who.id } : { patient: cleanPatient(draft) }), ...answers,
      })
      setLast(data)
      reset()
      onCreated(data)
    } catch (err) {
      const data = err.response?.data
      if (data?.duplicates) setSimilar(data.duplicates)
      else if (data?.no_places) {
        if (await confirm({ title: 'Não há vagas', message: `${data.message} ${later ? 'Quer marcar na mesma?' : 'Quer dar uma senha extra?'}`, confirmLabel: later ? 'Marcar extra' : 'Dar senha extra', cancelLabel: 'Voltar', tone: 'dark' })) {
          return submit(null, { ...answers, extra: true }, who)
        }
      } else setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title="Nova senha ou marcação">
      {last && !patient && !draft && (
        <div className="mb-4 rounded-xl bg-sky-50 border border-sky-200 p-4 flex items-center justify-between gap-3">
          <div>
            <p className={`font-black text-sky-900 ${last.number ? 'text-3xl' : 'text-lg leading-tight'}`}>{last.number ?? `Marcada para ${longDay(last.day)}`}</p>
            <p className="text-sm text-sky-900">{last.patient.name} · {last.specialty.name}</p>
          </div>
          <Button tone="plain" onClick={() => onPrint(last)} className="whitespace-nowrap">Reimprimir</Button>
        </div>
      )}
      <ErrorBox>{error}</ErrorBox>

      {!patient && !draft && (
        <>
          <Field label="N.º do BI, nome ou telefone" hint="Com o BI, um paciente novo fica logo com o nome preenchido">
            <input type="search" autoComplete="off" className={inputCls} value={search} onChange={e => setSearch(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') setSearch(s => `${s} `) }} />
          </Field>
          <ScanCard className="w-full mt-3" onRead={card => { setScanned(card); setSearch(card.bi) }} />
          {found && (
            <ul className="mt-3 divide-y divide-gray-100 border border-gray-200 rounded-xl max-h-72 overflow-y-auto">
              {found.map(p => (
                <li key={p.id}>
                  <button type="button" onClick={() => setPatient(p)} className="w-full text-left px-3 py-2.5 hover:bg-sky-50">
                    <span className="block font-medium text-gray-900">{p.name}</span>
                    <span className="block text-sm text-gray-600">{about(p)}</span>
                  </button>
                </li>
              ))}
              {found.length === 0 && <li className="px-3 py-3 text-sm text-gray-600">Nenhum paciente encontrado.</li>}
            </ul>
          )}
          <Button tone="plain" className="w-full mt-3"
            onClick={() => setDraft({ ...EMPTY_PATIENT, name: /\d/.test(search) ? '' : search.trim() })}>
            Registar paciente novo
          </Button>
        </>
      )}

      {(patient || draft) && (
        <form onSubmit={submit} className="space-y-4">
          {patient
            ? <div className="rounded-xl bg-gray-50 border border-gray-200 px-3 py-2.5">
                <p className="font-medium text-gray-900">{patient.name}</p>
                <p className="text-sm text-gray-600">{about(patient)}</p>
              </div>
            : <PatientForm value={draft} onChange={setDraft} clinical={user.role !== 'recepcao'}
                onUse={p => { setPatient(p); setDraft(null); setSimilar(null) }} />}
          <Field label="Especialidade">
            <select required className={inputCls} value={specialtyId} onChange={e => { setSpecialtyId(e.target.value); setDay(null) }}>
              <option value="">Escolher…</option>
              {specialties.filter(s => s.active).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <div role="group" aria-label="Para quando" className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-gray-100">
            {[[false, 'Hoje'], [true, 'Outro dia']].map(([v, label]) => (
              <button key={label} type="button" aria-pressed={later === v} onClick={() => setLater(v)}
                className={`min-h-[44px] rounded-lg text-sm font-semibold ${later === v ? 'bg-white text-sky-800 shadow-sm' : 'text-gray-600'}`}>{label}</button>
            ))}
          </div>
          {later && (specialtyId
            ? <SpecialtyDays specialtyId={specialtyId} value={day} onChange={setDay} allowFull />
            : <p className="text-sm text-gray-600">Escolha primeiro a especialidade para ver os dias.</p>)}
          <Field label="Atendimento prioritário">
            <select className={inputCls} value={priority} onChange={e => setPriority(e.target.value)}>
              <option value="">Não</option>
              {PRIORITY_REASONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Field>
          {similar && !patient && <DuplicateWarning patients={similar} useLabel="Usar esta" busy={saving}
            onUse={p => { setPatient(p); setDraft(null); setSimilar(null); submit(null, {}, p) }}
            onCreate={() => { setSimilar(null); submit(null, { duplicate_ok: true }) }} />}
          <div className="flex gap-3">
            <Button tone="plain" onClick={reset}>Cancelar</Button>
            <Button type="submit" disabled={saving || (later && !day)} className="flex-1">
              {saving ? 'A gravar…' : !later ? 'Tirar senha' : day ? `Marcar para ${shortDay(day)}` : 'Escolha o dia'}
            </Button>
          </div>
        </form>
      )}
    </Card>
  )
}
