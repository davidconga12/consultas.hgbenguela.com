import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { errorMessage } from '../services/api'
import { Button, ErrorBox, Modal } from './ui'
import PatientForm from './PatientForm'
import { CLINICAL_FIELDS, cleanPatient } from '../utils/patient'

/** Ficha do paciente numa janela: registar ou editar. */
export default function PatientModal({ title, initial, save, onClose, onSaved }) {
  const { user } = useAuth()
  const clinical = user.role !== 'recepcao'
  const [form, setForm] = useState(initial)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const body = cleanPatient(form)
      if (!clinical) CLINICAL_FIELDS.forEach(k => delete body[k])
      onSaved((await save(body)).data)
    } catch (err) {
      setError(errorMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal wide title={title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <PatientForm value={form} onChange={setForm} clinical={clinical} />
        <ErrorBox>{error}</ErrorBox>
        <div className="flex gap-3">
          <Button tone="plain" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving} className="flex-1">{saving ? 'A gravar…' : 'Gravar ficha'}</Button>
        </div>
      </form>
    </Modal>
  )
}
