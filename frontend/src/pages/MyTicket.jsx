import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useToast } from '../context/ToastContext'
import { useConfirm } from '../hooks/useConfirm'
import { useLive } from '../hooks/useLive'
import { cancelOnline, getOnlineTicket, takeBooked, errorMessage } from '../services/api'
import PublicShell from '../components/PublicShell'
import { Button, Card, Live, Spinner } from '../components/ui'
import { duration } from '../utils/triage'
import { longDay } from '../utils/days'

const FINAL = {
  concluido: ['✅', 'A consulta terminou', 'Obrigado. As melhoras.'],
  faltou:    ['⏰', 'Não apareceu às chamadas', 'Fale com a recepção, que o pode pôr outra vez na fila.'],
  anulado:   ['✕', 'Senha anulada', 'O lugar ficou livre para outra pessoa.'],
}

/** /senha/:token — acompanhar a senha no telemóvel, sem instalar nada. */
export default function MyTicket() {
  const { token } = useParams()
  return <Tracking key={token} token={token} />
}

function Tracking({ token }) {
  const { state } = useLocation()
  const confirm = useConfirm()
  const { add } = useToast()
  const [missing, setMissing] = useState(false)
  const { data: t, error, reload, updatedAt } = useLive(() => getOnlineTicket(token).catch(err => {
    if (err.response?.status === 404) setMissing(true)
    throw err
  }), [token])
  useWakeUp(t)
  const booked = t?.status === 'marcado'

  async function giveUp() {
    if (!(await confirm(booked ? { title: 'Desmarcar a consulta?', message: 'O lugar fica livre para outra pessoa.', confirmLabel: 'Desmarcar', cancelLabel: 'Manter', tone: 'danger' } : { title: `Desistir da senha ${t.number}?`, message: 'Perde o lugar, que fica livre para outra pessoa.', confirmLabel: 'Desistir', cancelLabel: 'Manter a senha', tone: 'danger' }))) return
    try { await cancelOnline(token) } catch (err) { add({ type: 'error', title: errorMessage(err) }) }
    reload()
  }

  if (missing) return <PublicShell><Message icon="🔎" title="Esta senha não existe" text="Verifique o endereço ou tire uma senha nova."><Again /><Link to="/minhas-marcacoes" className="block mt-3 text-sky-700 font-semibold">Procurar as minhas marcações</Link></Message></PublicShell>
  if (!t) return <PublicShell><Card>{error ? <p className="text-center text-gray-600 py-8">Sem ligação. A tentar de novo…</p> : <Spinner />}</Card></PublicShell>

  const over = t.status === 'anulado' && !t.number ? ['✕', 'Consulta desmarcada', 'O lugar ficou livre para outra pessoa.']
    : FINAL[t.status] ?? (!t.is_today && !t.is_future && ['📅', booked ? 'A consulta marcada já passou' : 'Senha de outro dia', booked ? 'Se não pôde vir, marque outra.' : 'As senhas só valem no próprio dia.'])
  return (
    <PublicShell>
      {state?.existing && <p className="rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm px-4 py-3">{booked ? 'Já tinha esta consulta marcada. Para mudar de dia, desmarque-a e marque outra.' : 'Este telemóvel já tinha uma senha para hoje. É esta.'}</p>}
      <Card className="text-center !p-6">
        <p className="text-sm text-gray-500">{t.name} · {t.specialty}</p>
        {t.number
          ? <p className={`text-6xl font-black mt-1 ${over ? 'text-gray-500' : 'text-sky-800'}`}>{t.number}</p>
          : <p className={`text-3xl font-black mt-2 first-letter:uppercase ${over ? 'text-gray-500' : 'text-sky-800'}`}>{t.is_today ? 'A consulta é hoje' : longDay(t.day)}</p>}
        {!over && !booked && <div className="flex justify-center"><Live at={error ? null : updatedAt} /></div>}
      </Card>

      {over ? <Message icon={over[0]} title={over[1]} text={over[2]}>{!t.next && t.status !== 'faltou' && <Again />}</Message> : booked ? <Booked t={t} token={token} reload={reload} /> : <Progress t={t} />}

      {t.next && (
        <Link to={`/senha/${t.next.token}`} className="block rounded-2xl bg-sky-600 text-white px-5 py-4 font-semibold">
          Foi encaminhado para {t.next.specialty}.<span className="block text-sky-100 text-sm mt-0.5">Ver a senha {t.next.number} →</span>
        </Link>
      )}
      {t.can_cancel && <button type="button" onClick={giveUp} className="w-full min-h-[44px] text-sm font-semibold text-red-700">{booked ? 'Desmarcar a consulta' : 'Já não preciso da senha'}</button>}
    </PublicShell>
  )
}

/** Consulta marcada: a senha só se tira no próprio dia. */
function Booked({ t, token, reload }) {
  const { add } = useToast()
  const [busy, setBusy] = useState(false)

  async function take() {
    setBusy(true)
    try { await takeBooked(token) } catch (err) { add({ type: 'error', title: errorMessage(err) }) }
    await reload()
    setBusy(false)
  }

  if (t.no_clinic) {
    return (
      <div role="alert" className="rounded-2xl bg-amber-50 border-2 border-amber-300 px-5 py-4 text-amber-950">
        <p className="font-bold">Nesse dia já não há consultas{t.note && `: ${t.note}`}</p>
        <p className="text-sm mt-1">Não venha sem falar com a recepção, que lhe muda o dia. Também pode desmarcar aqui e marcar outra.</p>
      </div>
    )
  }
  if (!t.is_today) {
    return <Note title="Consulta marcada">O seu lugar está guardado. A senha tira-se no próprio dia, nesta página ou na recepção do hospital. Guarde este endereço.</Note>
  }
  return (
    <Card className="text-center">
      {t.take_from
        ? <p className="text-gray-700">Pode tirar a senha nesta página a partir das <strong>{t.take_from}</strong>.</p>
        : <>
            <p className="text-gray-700 mb-4">O seu lugar está guardado. Tire agora a senha: é ela que conta para a ordem.</p>
            <Button disabled={busy} onClick={take} className="w-full !text-base !min-h-[52px]">{busy ? 'A tirar a senha…' : 'Tirar a senha de hoje'}</Button>
          </>}
      <p className="text-sm text-gray-500 mt-4">Se já está no hospital, leia o código QR da entrada ou fale com a recepção.</p>
    </Card>
  )
}

function Progress({ t }) {
  if (t.destination) {
    return (
      <div role="alert" className="rounded-2xl bg-emerald-600 text-white text-center px-5 py-8 shadow-lg">
        <p className="text-4xl" aria-hidden="true">📢</p>
        <p className="text-xl font-bold mt-2">É a sua vez!</p>
        <p className="mt-4 text-emerald-50">Dirija-se a</p>
        <p className="text-4xl font-black">{t.destination}</p>
      </div>
    )
  }
  if (t.status === 'consulta') return <Message icon="🩺" title="Está em consulta" />

  return (
    <>
      <Card>
        <div className="grid grid-cols-2 divide-x divide-gray-100 text-center">
          <div>
            <p className="text-4xl font-black text-gray-800 tabular-nums">{t.ahead}</p>
            <p className="text-sm text-gray-500 mt-1">{t.ahead === 1 ? 'pessoa à frente' : 'pessoas à frente'}</p>
          </div>
          <div>
            <p className="text-4xl font-black text-gray-800 tabular-nums whitespace-nowrap">{t.minutes < 5 ? 'Já' : duration(Math.round(t.minutes / 5) * 5)}</p>
            <p className="text-sm text-gray-500 mt-1">{t.minutes < 5 ? 'a seguir' : 'de espera, mais ou menos'}</p>
          </div>
        </div>
        <p className="text-sm text-gray-600 mt-5 pt-4 border-t border-gray-100">Os casos urgentes passam à frente, por isso a ordem pode mudar.</p>
      </Card>
      {t.status === 'reservado' && (
        <div className="rounded-2xl bg-amber-50 border-2 border-amber-300 px-5 py-4">
          <p className="font-bold text-amber-950">Quando chegar, confirme a chegada</p>
          <p className="text-sm text-amber-950 mt-1">Aponte a câmara deste telemóvel ao código QR da entrada, ou fale com a recepção. Só é chamado depois disso.</p>
          <p className="text-sm text-amber-950 mt-2">Venha com tempo: antes da consulta ainda passa pela triagem.</p>
        </div>
      )}
      {t.status === 'triagem' && <Note title="Chegada confirmada">Aguarde na sala. Vai ser chamado primeiro para a triagem.</Note>}
      {t.status === 'espera' && (
        <Note title={t.ahead < 3 ? 'Está quase na sua vez' : 'Está na fila'}>
          {t.absences > 0 ? 'Foi chamado e não apareceu. À segunda falta perde o lugar: fique perto do painel.' : 'Fique atento ao painel da sala de espera. Esta página também avisa quando for chamado.'}
        </Note>
      )}
    </>
  )
}

function Note({ title, children }) {
  return (
    <div className="rounded-2xl bg-sky-50 border border-sky-200 px-5 py-4 text-sky-950">
      <p className="font-bold">{title}</p><p className="text-sm mt-1">{children}</p>
    </div>
  )
}

export function Message({ icon, title, text, children }) {
  return (
    <Card className="text-center !py-8">
      <p className="text-4xl" aria-hidden="true">{icon}</p>
      <p className="text-lg font-bold text-gray-800 mt-3">{title}</p>
      {text && <p className="text-gray-600 mt-1">{text}</p>}
      {children}
    </Card>
  )
}

const Again = () => <Link to="/senhas" className="inline-flex items-center mt-5 min-h-[48px] px-5 rounded-xl bg-sky-600 text-white font-semibold">Tirar senha ou marcar</Link>

/** Vibra e muda o título do separador quando está quase, e quando é chamado (de novo também). */
function useWakeUp(t) {
  const moment = !t ? null : t.destination ? `chamado-${t.call_id}` : t.status === 'espera' && t.ahead < 3 ? 'quase' : ''
  const before = useRef(null)
  useEffect(() => {
    if (moment === null) return
    if (moment && before.current !== null && before.current !== moment) navigator.vibrate?.(moment === 'quase' ? 400 : [600, 200, 600, 200, 600])
    before.current = moment
  }, [moment])
  useEffect(() => {
    if (!t) return
    const old = document.title
    document.title = t.destination ? `📢 ${t.number}: ${t.destination}` : !t.number ? 'Consulta marcada' : t.ahead !== null ? `${t.number} · ${t.ahead} à frente` : t.number
    return () => { document.title = old }
  }, [t])
}
