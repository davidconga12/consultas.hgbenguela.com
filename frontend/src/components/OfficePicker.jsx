import { useState, useEffect } from 'react'
import { officesApi, errorMessage } from '../services/api'
import { useMyOffice } from '../hooks/useMyOffice'
import { Modal, ErrorBox } from './ui'

// "Onde vai trabalhar?" — o médico confirma-o ao entrar
export default function OfficePicker({ required, onClose }) {
  const { office, setOffice } = useMyOffice()
  const [offices, setOffices] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    officesApi.list().then(r => setOffices(r.data.filter(o => o.active))).catch(err => setError(errorMessage(err)))
  }, [])

  async function pick(id) {
    setSaving(true)
    setError('')
    try {
      await setOffice(id)
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="Onde vai trabalhar?" onClose={required ? undefined : onClose}>
      <p className="text-sm text-gray-600 mb-4">Os pacientes são chamados no painel para este consultório.</p>
      <ErrorBox>{error}</ErrorBox>
      <div className="space-y-2">
        {offices?.map(o => (
          <button key={o.id} onClick={() => pick(o.id)} disabled={saving}
            className={`w-full text-left border-2 rounded-xl px-4 py-3 ${office?.id === o.id ? 'border-sky-600 bg-sky-50' : 'border-gray-200 hover:border-sky-400'}`}>
            <span className="block font-semibold text-gray-800">{o.name}</span>
            <span className="block text-sm text-gray-500">{o.specialties.map(s => s.name).join(', ') || 'Sem especialidades'}</span>
          </button>
        ))}
        {!offices && !error && <p className="text-sm text-gray-500 py-4 text-center">A carregar…</p>}
        {offices?.length === 0 && <p className="text-sm text-gray-600">Ainda não há consultórios. O administrador cria-os nas Configurações.</p>}
      </div>
    </Modal>
  )
}
