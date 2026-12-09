import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { connectTv } from '../services/api'
import PanelPicker from '../components/PanelPicker'

// /ligar-tv/:code — aberto ao ler o código QR da TV (/tv) com o telemóvel
export default function ConnectTv() {
  const { code } = useParams()
  const { user } = useAuth()
  const [saving, setSaving] = useState(false)
  const [done, setDone]     = useState('')
  const [error, setError]   = useState('')

  async function handleUse(path) {
    setSaving(true)
    setError('')
    try {
      await connectTv(code, path)
      setDone(path)
    } catch (err) {
      setError(err.response?.data?.message ?? 'Não foi possível ligar a TV')
    } finally {
      setSaving(false)
    }
  }

  if (user?.role !== 'admin') {
    return <p className="text-sm text-gray-600 bg-white rounded-xl p-6 max-w-lg">Só um administrador pode ligar TVs.</p>
  }

  if (done) {
    return (
      <div className="bg-white rounded-xl shadow-sm p-6 max-w-lg space-y-2">
        <p className="text-lg font-semibold text-green-700">✅ TV ligada</p>
        <p className="text-sm text-gray-600">Em poucos segundos a TV abre <span className="font-mono">{done}</span>.</p>
        <Link to="/configuracoes" className="text-sm text-sky-700 underline">Voltar às configurações</Link>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-xl font-semibold text-gray-800">Ligar TV</h1>
        <p className="text-sm text-gray-500">Código <span className="font-mono font-semibold">{code}</span> — escolha o que esta TV vai mostrar.</p>
      </div>
      {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 max-w-lg">{error}</p>}
      <div className="bg-white rounded-xl border border-gray-200 p-5 max-w-lg"><PanelPicker onUse={handleUse} using={saving} /></div>
    </div>
  )
}
