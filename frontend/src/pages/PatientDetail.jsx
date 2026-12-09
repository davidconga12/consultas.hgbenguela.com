import { useState, useEffect, useCallback } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useConfirm } from '../hooks/useConfirm'
import { deletePatient, getPatient, updatePatient, errorMessage } from '../services/api'
import { Button, Card, Empty, ErrorBox, PageTitle, Spinner, TriageBadge } from '../components/ui'
import PatientModal from '../components/PatientModal'

const date = d => new Date(`${d}T12:00`).toLocaleDateString('pt-PT')
const time = d => new Date(d).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })

const vitals = t => [
  t.blood_pressure && `PA ${t.blood_pressure}`, t.temperature && `${t.temperature} °C`, t.heart_rate && `${t.heart_rate} bpm`,
  t.spo2 && `SpO₂ ${t.spo2}%`, t.weight && `${t.weight} kg`,
].filter(Boolean).join(' · ')

export default function PatientDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { add } = useToast()
  const confirm = useConfirm()
  const [patient, setPatient] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)

  const load = useCallback(() => getPatient(id)
    .then(r => { setPatient(r.data); setError('') })
    .catch(err => setError(errorMessage(err))), [id])
  useEffect(() => { load() }, [load])

  async function remove() {
    if (!(await confirm({
      title: 'Eliminar esta ficha?', message: `A ficha de ${patient.name} é apagada e não pode ser recuperada.`,
      confirmLabel: 'Eliminar ficha', tone: 'danger',
    }))) return
    try {
      await deletePatient(id)
      navigate('/pacientes', { replace: true })
    } catch (err) {
      add({ type: 'error', title: errorMessage(err) })
    }
  }

  const back = <Button tone="plain" onClick={() => navigate(-1)}>✕ Fechar</Button>
  if (!patient) {
    return (
      <>
        <PageTitle action={back}>Ficha do paciente</PageTitle>
        {error ? <ErrorBox>{error}</ErrorBox> : <Spinner />}
      </>
    )
  }

  const clinical = user.role !== 'recepcao'
  const rows = [
    ['Idade', patient.age !== null && `${patient.age} anos (${date(patient.birth_date)})`],
    ['Sexo', { F: 'Feminino', M: 'Masculino' }[patient.sex]],
    ['Telefone', patient.phone],
    ['BI', patient.bi && `${patient.bi}${{ confirmado: ' ✓ confirmado na AGT', documento: ' ✓ documento visto', nao_encontrado: ' ⚠ não encontrado na AGT' }[patient.bi_status] ?? ''}`],
    ['Morada', patient.address],
    ['Acompanhante', [patient.companion_name, patient.companion_phone].filter(Boolean).join(' · ')],
    ...(clinical ? [['Grupo sanguíneo', patient.blood_type], ['Observações', patient.notes]] : []),
  ]

  return (
    <>
      <PageTitle sub={patient.code} action={
        <div className="flex flex-wrap gap-2">
          {user.role !== 'medico' && <Button tone="plain" onClick={() => setEditing(true)}>Editar dados</Button>}
          {user.role === 'admin' && patient.tickets.length === 0 && <Button tone="danger" onClick={remove}>Eliminar</Button>}
          {back}
        </div>}>{patient.name}</PageTitle>
      <ErrorBox>{error}</ErrorBox>
      {clinical && patient.allergies && (
        <p className="mb-5 font-medium text-red-800 bg-red-50 border border-red-200 rounded-xl px-4 py-3">Alergias: {patient.allergies}</p>
      )}
      <div className="grid lg:grid-cols-[20rem_minmax(0,1fr)] gap-5 items-start">
        <Card title="Dados">
          <dl className="space-y-3 text-sm">
            {rows.map(([k, v]) => (
              <div key={k}><dt className="text-gray-600">{k}</dt><dd className="text-gray-900 font-medium whitespace-pre-line">{v || '—'}</dd></div>
            ))}
          </dl>
        </Card>
        <Card title="Atendimentos">
          {patient.tickets.length === 0 && <Empty>Ainda não tirou nenhuma senha.</Empty>}
          <ul className="divide-y divide-gray-200">
            {patient.tickets.map(t => (
              <li key={t.id} className="py-4 first:pt-0">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="font-semibold text-gray-900">{date(t.day)}</span>
                  {t.number && <span className="font-mono">{t.number}</span>}
                  <span className="text-gray-700">{t.specialty.name}</span>
                  {t.number && <TriageBadge ticket={t} />}
                  <span className="text-sm text-gray-600 ml-auto">{t.outcome_label ?? t.status_label}</span>
                </div>
                {t.doctor && <p className="text-sm text-gray-600 mt-1">{t.doctor}{t.office && ` · ${t.office.name}`}</p>}
                {t.complaint && <p className="text-sm text-gray-900 mt-2">Queixa: {t.complaint}</p>}
                {vitals(t) && <p className="text-sm text-gray-700 mt-1">{vitals(t)}</p>}
                {t.clinical_notes && <p className="text-sm text-gray-900 mt-2 whitespace-pre-line bg-gray-50 rounded-xl px-3 py-2">{t.clinical_notes}</p>}
                <details className="mt-2 text-sm text-gray-600">
                  <summary className="cursor-pointer py-1">Percurso</summary>
                  <ul className="mt-1 space-y-1">
                    {t.logs.map((l, i) => <li key={i}>{time(l.created_at)} · {l.action}{l.user_name && ` (${l.user_name})`}</li>)}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      {editing && (
        <PatientModal title="Editar dados" initial={patient} save={d => updatePatient(id, d)}
          onClose={() => setEditing(false)} onSaved={() => { setEditing(false); load() }} />
      )}
    </>
  )
}
