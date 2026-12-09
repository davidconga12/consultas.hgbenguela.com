import { useState, useEffect, useRef } from 'react'
import { useParams, Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getQrLoginRequest, answerQrLogin } from '../services/api'

// Nome curto do aparelho a partir do navegador (para a pessoa reconhecer o ecrã)
function deviceName(agent = '') {
  if (/okhttp/i.test(agent)) return '📱 App da equipa'
  if (/smart-?tv|tizen|webos|hbbtv|android tv|bravia|googletv|crkey/i.test(agent)) return '📺 TV'
  if (/ipad|tablet|tab\b|sm-t|android(?!.*mobile)/i.test(agent)) return '📱 Tablet'
  if (/iphone|android.*mobile|mobile/i.test(agent)) return '📱 Telemóvel'
  if (/windows|macintosh|linux|cros/i.test(agent)) return '💻 Computador'
  return 'Aparelho desconhecido'
}

// /entrar-qr/:code — aberto ao ler, com o telemóvel, o código QR da página de login de outro ecrã.
// Se o telemóvel acabou de entrar a partir deste link, o outro ecrã entra logo (sem perguntar de novo).
export default function QrLoginApprove() {
  const { code } = useParams()
  const { user } = useAuth()
  const autoApprove = useLocation().state?.autoApprove === true
  const answered = useRef(false)
  const [request, setRequest] = useState(null)
  const [error, setError]     = useState('')
  const [done, setDone]       = useState('')
  const [saving, setSaving]   = useState(false)

  useEffect(() => {
    if (autoApprove) { answer(true); return }
    getQrLoginRequest(code)
      .then(({ data }) => setRequest(data))
      .catch(err => setError(err.response?.data?.message ?? 'Não foi possível ler o pedido.'))
  }, [code]) // eslint-disable-line react-hooks/exhaustive-deps

  async function answer(approve) {
    if (answered.current) return
    answered.current = true
    setSaving(true)
    setError('')
    try {
      await answerQrLogin(code, approve)
      setDone(approve ? 'approved' : 'denied')
    } catch (err) {
      answered.current = false
      setError(err.response?.data?.message ?? 'Não foi possível responder.')
    } finally {
      setSaving(false)
    }
  }

  const box = 'bg-white rounded-xl shadow-sm p-6 max-w-lg space-y-3'

  if (done === 'approved') {
    return (
      <div className={box}>
        <p className="text-lg font-semibold text-green-700">✅ Sessão iniciada no outro ecrã</p>
        <p className="text-sm text-gray-600">Em poucos segundos o ecrã entra com a conta de <strong>{user?.name}</strong>. Termine lá a sessão quando acabar.</p>
        <Link to="/" className="text-sm text-sky-700 underline">Voltar ao início</Link>
      </div>
    )
  }
  if (done === 'denied') {
    return (
      <div className={box}>
        <p className="text-lg font-semibold text-gray-800">Pedido recusado</p>
        <p className="text-sm text-gray-600">O outro ecrã não entrou com a sua conta.</p>
        <Link to="/" className="text-sm text-sky-700 underline">Voltar ao início</Link>
      </div>
    )
  }

  return (
    <div className={box}>
      <h1 className="text-xl font-semibold text-gray-800">Entrar noutro ecrã?</h1>
      {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
      {!request && !error && <p className="text-sm text-gray-400">{autoApprove ? 'A iniciar a sessão no outro ecrã…' : 'A carregar…'}</p>}
      {request && (
        <>
          <p className="text-sm text-gray-600">
            Um ecrã pediu para entrar com a sua conta (<strong>{user?.name}</strong>):
          </p>
          <div className="bg-gray-50 border rounded-lg px-4 py-3 text-sm space-y-1">
            <p className="font-semibold text-gray-800">{deviceName(request.agent)}</p>
            <p className="text-gray-500">Pedido às {new Date(request.created_at).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })} · IP {request.ip}</p>
          </div>
          <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            Só confirme se foi <strong>você</strong> que leu o código no ecrã que está à sua frente.
            Esse ecrã fica com acesso à sua conta durante 12 horas ou até terminar lá a sessão.
          </p>
          <div className="flex gap-3">
            <button type="button" disabled={saving} onClick={() => answer(false)}
              className="flex-1 border rounded-lg py-2.5 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50">
              Não fui eu
            </button>
            <button type="button" disabled={saving} onClick={() => answer(true)}
              className="flex-1 bg-sky-600 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-sky-700 disabled:opacity-50">
              {saving ? 'A confirmar…' : 'Sim, entrar'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
