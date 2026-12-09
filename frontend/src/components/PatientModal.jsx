import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { errorMessage } from '../services/api'
import { Button, ErrorBox, Modal } from './ui'
import DuplicateWarning from './DuplicateWarning'
import PatientForm from './PatientForm'
import { CLINICAL_FIELDS, cleanPatient } from '../utils/patient'

/** Ficha do paciente numa janela: registar ou editar. */
export default function PatientModal({ title, initial, save, onClose, onSaved }) {
  const { user } = useAuth()
  const clinical = user.role !== 'recepcao'
  const [form, setForm] = useState(initial)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [similar, setSimilar] = useState(null)

  async function submit(e, duplicateOk = false) {
    e?.preventDefault()
    setSaving(true)
    setError('')
    try {
      const body = cleanPatient(form)
      if (!clinical) CLINICAL_FIELDS.forEach(k => delete body[k])
      onSaved((await save(duplicateOk ? { ...body, duplicate_ok: true } : body)).data)
    } catch (err) {
      const found = err.response?.data?.duplicates
      setSimilar(found ?? null)
      if (!found) setError(errorMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal wide title={title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <PatientForm value={form} onChange={setForm} clinical={clinical} onUse={onSaved} />
        <ErrorBox>{error}</ErrorBox>
        {similar && <DuplicateWarning patients={similar} useLabel="Abrir esta ficha" busy={saving} onUse={onSaved} onCreate={() => submit(null, true)} />}
        <div className="flex gap-3">
          <Button tone="plain" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving} className="flex-1">{saving ? 'A gravar…' : 'Gravar ficha'}</Button>
        </div>
      </form>
    </Modal>
  )
}
