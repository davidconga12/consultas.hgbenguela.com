import { useState, useEffect } from 'react'
import QRCode from 'qrcode'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useConfig } from '../context/ConfigContext'
import Logo from '../components/Logo'
import { useConfirm } from '../hooks/useConfirm'
import { createQuickLogin, forgetQuickLogin, createQrLogin, getQrLogin } from '../services/api'
import {
  getQuickLogins, addQuickLogin, removeQuickLogin, hasQuickLogin,
  pinOfferDeclined, declinePinOffer,
} from '../utils/quickLogins'

const inputCls = 'w-full border border-gray-200 rounded-xl px-3.5 py-3 text-sm focus:ring-2 focus:ring-sky-300 focus:outline-none'
const pinCls   = 'w-full border border-gray-200 rounded-lg px-3 py-3 text-2xl text-center tracking-[0.5em] font-mono focus:ring-2 focus:ring-sky-300 focus:outline-none'
const onlyDigits = v => v.replace(/\D/g, '').slice(0, 6)

export default function Login() {
  const confirm = useConfirm()
  const { login, loginWithPin, startSession } = useAuth()
  const { hospitalName, hospitalSubtitle } = useConfig()
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from?.pathname ?? '/'

  const [profiles, setProfiles] = useState(getQuickLogins)
  // 'profiles' (escolher conta) | 'pin' (PIN da conta escolhida) | 'password' | 'offer' (criar PIN depois de entrar) | 'qr'
  const [step, setStep]         = useState(() => getQuickLogins().length ? 'profiles' : 'password')
  const [chosen, setChosen]     = useState(null)
  const [form, setForm]         = useState({ email: '', password: '' })
  const [pin, setPin]           = useState('')
  const [pin2, setPin2]         = useState('')
  const [loggedUser, setLoggedUser] = useState(null)
  const [error, setError]       = useState('')
  const [loading, setLoading]   = useState(false)

  // Veio de ler o QR de outro ecrã: ao entrar aqui, esse ecrã entra também
  const fromQr = from.startsWith('/entrar-qr/')

  function goIn() {
    if (fromQr) return navigate(from, { replace: true, state: { autoApprove: true } })
    navigate(from, { replace: true })
  }

  async function handlePassword(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const u = await login(form.email, form.password)
      if (!fromQr && !hasQuickLogin(u.id) && !pinOfferDeclined(u.id)) {
        setLoggedUser(u)
        setStep('offer')
        setLoading(false)
        return
      }
      goIn()
    } catch (err) {
      setError(err.response?.data?.errors?.email?.[0] ?? 'Erro ao iniciar sessão.')
      setLoading(false)
    }
  }

  async function handlePin(e) {
    e.preventDefault()
    if (pin.length < 4) return
    setError('')
    setLoading(true)
    try {
      await loginWithPin(chosen, pin)
      goIn()
    } catch (err) {
      const data = err.response?.data
      setError(data?.message ?? 'Erro ao iniciar sessão.')
      setPin('')
      if (data?.forget) {
        removeQuickLogin(chosen.id)
        const rest = getQuickLogins()
        setProfiles(rest)
        setChosen(null)
        setStep('password')
      }
      setLoading(false)
    }
  }

  async function handleCreatePin(e) {
    e.preventDefault()
    if (pin.length < 4) return setError('O PIN tem de ter 4 a 6 números.')
    if (pin !== pin2) return setError('Os PINs não são iguais.')
    setError('')
    setLoading(true)
    try {
      const { data } = await createQuickLogin(pin, navigator.userAgent.slice(0, 100))
      addQuickLogin({ id: data.id, secret: data.secret, user_id: loggedUser.id, name: loggedUser.name, role_label: loggedUser.role_label })
      goIn()
    } catch (err) {
      setError(err.response?.data?.message ?? 'Não foi possível criar o PIN.')
      setLoading(false)
    }
  }

  function skipPin() {
    declinePinOffer(loggedUser.id)
    goIn()
  }

  async function forget(q) {
    if (!(await confirm({ icon: '🔑', title: 'Esquecer neste dispositivo?', tone: 'danger', confirmLabel: 'Esquecer',
      message: `${q.name} deixa de entrar com PIN neste aparelho. Da próxima vez entra com email e senha.` }))) return
    forgetQuickLogin({ id: q.id, secret: q.secret }).catch(() => {})
    removeQuickLogin(q.id)
    const rest = getQuickLogins()
    setProfiles(rest)
    if (!rest.length) setStep('password')
  }

  const pickProfile = q => { setChosen(q); setPin(''); setError(''); setStep('pin') }
  const backToProfiles = () => { setChosen(null); setPin(''); setError(''); setStep(profiles.length ? 'profiles' : 'password') }

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-800 to-sky-600 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-8">
          <Logo size={104} className="mx-auto mb-4 shadow-lg" />
          <h1 className="text-2xl font-bold text-white">{hospitalName}</h1>
          <p className="text-sky-200 text-sm mt-1">{hospitalSubtitle || 'Sistema de Gestão de Pacientes'}</p>
        </div>

        <div className="bg-white rounded-2xl shadow-xl p-7">
          {!error && step !== 'offer' && new URLSearchParams(location.search).get('inactivo') && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-lg px-4 py-2.5 mb-4">
              A sessão terminou por inactividade. Entre de novo.
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-2.5 mb-4">
              {error}
            </div>
          )}

          {/* ── Contas guardadas neste dispositivo ── */}
          {step === 'profiles' && (
            <>
              <h2 className="text-lg font-semibold text-gray-800 mb-4">Quem está a entrar?</h2>
              <div className="space-y-2">
                {profiles.map(q => (
                  <div key={q.id} className="flex items-center gap-2">
                    <button type="button" onClick={() => pickProfile(q)}
                      className="flex-1 flex items-center gap-3 border border-gray-200 hover:border-sky-400 hover:bg-sky-50 rounded-xl px-3 py-2.5 text-left transition-colors">
                      <span className="w-10 h-10 rounded-full bg-sky-600 text-white flex items-center justify-center font-bold flex-shrink-0">
                        {q.name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-gray-800 truncate">{q.name}</span>
                        <span className="block text-xs text-gray-400">{q.role_label}</span>
                      </span>
                    </button>
                    <button type="button" onClick={() => forget(q)} title="Esquecer neste dispositivo"
                      className="text-gray-300 hover:text-red-500 text-xl px-2">×</button>
                  </div>
                ))}
              </div>
              <button type="button" onClick={() => { setError(''); setStep('password') }}
                className="w-full mt-4 text-sm text-sky-700 hover:underline">
                Entrar com outra conta (email e senha)
              </button>
              <button type="button" onClick={() => { setError(''); setStep('qr') }}
                className="w-full mt-3 flex items-center justify-center gap-2 border border-gray-200 hover:border-sky-400 hover:bg-sky-50 rounded-xl py-3 text-sm text-gray-700 transition-colors">
                <span className="text-lg">📱</span> Entrar com código QR
              </button>
            </>
          )}

          {/* ── PIN da conta escolhida ── */}
          {step === 'pin' && chosen && (
            <form onSubmit={handlePin} className="space-y-4">
              <div className="text-center">
                <p className="text-sm text-gray-500">Olá,</p>
                <h2 className="text-lg font-semibold text-gray-800">{chosen.name}</h2>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">PIN</label>
                <input type="password" inputMode="numeric" autoComplete="off" autoFocus required
                  className={pinCls} value={pin} onChange={e => setPin(onlyDigits(e.target.value))} />
              </div>
              <button type="submit" disabled={loading || pin.length < 4}
                className="w-full bg-sky-600 text-white rounded-xl min-h-[46px] py-2.5 text-sm font-semibold hover:bg-sky-700 transition-colors disabled:opacity-50">
                {loading ? 'A verificar...' : 'Entrar'}
              </button>
              <button type="button" onClick={backToProfiles} className="w-full text-sm text-gray-500 hover:underline">
                ← Não sou eu
              </button>
            </form>
          )}

          {/* ── Email e senha ── */}
          {step === 'password' && (
            <>
              <h2 className="text-lg font-semibold text-gray-800 mb-5">Iniciar Sessão</h2>
              <form onSubmit={handlePassword} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                  <input type="email" required autoComplete="email" className={inputCls}
                    value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                    placeholder="utilizador@hospital.ao" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Senha</label>
                  <input type="password" required autoComplete="current-password" className={inputCls}
                    value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} />
                </div>
                <button type="submit" disabled={loading}
                  className="w-full bg-sky-600 text-white rounded-xl min-h-[46px] py-2.5 text-sm font-semibold hover:bg-sky-700 transition-colors disabled:opacity-50 mt-2">
                  {loading ? 'A verificar...' : 'Entrar'}
                </button>
              </form>
              {profiles.length > 0 && (
                <button type="button" onClick={backToProfiles} className="w-full mt-4 text-sm text-sky-700 hover:underline">
                  ← Escolher conta guardada
                </button>
              )}
              <button type="button" onClick={() => { setError(''); setStep('qr') }}
                className="w-full mt-3 flex items-center justify-center gap-2 border border-gray-200 hover:border-sky-400 hover:bg-sky-50 rounded-xl py-3 text-sm text-gray-700 transition-colors">
                <span className="text-lg">📱</span> Entrar com código QR
              </button>
            </>
          )}

          {/* ── Código QR: confirmar no telemóvel onde já tem sessão ── */}
          {step === 'qr' && (
            <QrLogin onSession={data => { startSession(data); goIn() }}
              onBack={() => { setError(''); setStep(profiles.length ? 'profiles' : 'password') }} />
          )}

          {/* ── Criar PIN depois de entrar com a senha ── */}
          {step === 'offer' && loggedUser && (
            <form onSubmit={handleCreatePin} className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-gray-800">Criar PIN neste dispositivo?</h2>
                <p className="text-sm text-gray-500 mt-1">
                  Da próxima vez toca no seu nome e escreve só o PIN. 5 PINs errados apagam o acesso rápido.
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">PIN (4 a 6 números)</label>
                <input type="password" inputMode="numeric" autoComplete="off" autoFocus
                  className={pinCls} value={pin} onChange={e => setPin(onlyDigits(e.target.value))} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Repetir PIN</label>
                <input type="password" inputMode="numeric" autoComplete="off"
                  className={pinCls} value={pin2} onChange={e => setPin2(onlyDigits(e.target.value))} />
              </div>
              <button type="submit" disabled={loading}
                className="w-full bg-sky-600 text-white rounded-xl min-h-[46px] py-2.5 text-sm font-semibold hover:bg-sky-700 transition-colors disabled:opacity-50">
                {loading ? 'A gravar...' : 'Criar PIN e entrar'}
              </button>
              <button type="button" onClick={skipPin} className="w-full text-sm text-gray-500 hover:underline">
                Agora não
              </button>
              <p className="text-xs text-gray-400">Use só em dispositivos do hospital, nunca num computador público.</p>
            </form>
          )}
        </div>
        <p className="text-center mt-5">
          <Link to="/senhas" className="inline-flex items-center min-h-[44px] px-4 text-sm font-semibold text-white underline underline-offset-4">É paciente? Tire a senha ou marque consulta</Link>
        </p>
      </div>
    </div>
  )
}

const QR_POLL_EVERY = 3000

/**
 * Mostra um código QR; quem o lê no telemóvel (já com sessão) confirma e este
 * ecrã entra com essa conta. Útil na TV ou num tablet partilhado, sem teclado.
 */
function QrLogin({ onSession, onBack }) {
  const [request, setRequest] = useState(null)
  const [qr, setQr]           = useState('')
  const [notice, setNotice]   = useState('')
  const [attempt, setAttempt] = useState(0)

  // Código novo (e outro quando expira ou é recusado)
  useEffect(() => {
    if (request) return
    let retry
    createQrLogin()
      .then(({ data }) => setRequest(data))
      .catch(() => { setNotice('Sem ligação ao servidor. A tentar de novo…'); retry = setTimeout(() => setAttempt(a => a + 1), 10000) })
    return () => clearTimeout(retry)
  }, [request, attempt])

  useEffect(() => {
    if (!request) return
    QRCode.toDataURL(`${window.location.origin}/entrar-qr/${request.code}`, { width: 480, margin: 1 }).then(setQr).catch(() => {})
    let stopped = false
    const t = setInterval(() => {
      getQrLogin(request.code, request.token)
        .then(({ data }) => {
          if (stopped) return
          if (data.status === 'approved') { stopped = true; clearInterval(t); onSession(data) }
          else if (data.status === 'denied') { setNotice('O pedido foi recusado no telemóvel. Novo código:'); setQr(''); setRequest(null) }
        })
        .catch(err => { if (err.response?.status === 404) { setQr(''); setRequest(null) } })
    }, QR_POLL_EVERY)
    return () => { stopped = true; clearInterval(t) }
  }, [request]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-gray-800">Entrar com código QR</h2>
      {notice && <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{notice}</p>}
      <div className="flex justify-center">
        {qr
          ? <img src={qr} alt="Código QR para entrar" className="w-56 h-56" />
          : <div className="w-56 h-56 flex items-center justify-center text-sm text-gray-400">A preparar…</div>}
      </div>
      <ol className="text-sm text-gray-600 list-decimal pl-5 space-y-1">
        <li>No telemóvel, aponte a câmara para o código.</li>
        <li>Entre com a sua conta (se ainda não tiver entrado).</li>
        <li>Carregue em <strong>Sim, entrar</strong>. Este ecrã entra com a sua conta.</li>
      </ol>
      <p className="text-xs text-gray-400">O código muda a cada 3 minutos e só serve uma vez.</p>
      <button type="button" onClick={onBack} className="w-full text-sm text-gray-500 hover:underline">
        ← Voltar
      </button>
    </div>
  )
}
