import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLive } from '../hooks/useLive'
import { confirmOnline, getOnline, requestOnline, errorMessage } from '../services/api'
import DayPicker from '../components/DayPicker'
import ScanCard from '../components/CardScanner'
import PublicShell from '../components/PublicShell'
import { Button, Card, Empty, ErrorBox, Field, Spinner, inputCls } from '../components/ui'
import { parseBi } from '../utils/bi'
import { PRIORITY_REASONS } from '../utils/triage'
import { longDay, shortDay, today } from '../utils/days'
import { myTickets, rememberTicket } from '../utils/myTickets'

/** O código dentro do que se colou: só os números, "123 456" ou o SMS inteiro. */
const codeIn = text => text.match(/(?<!\d)\d{6}(?!\d)/)?.[0] ?? text.replace(/\D/g, '').slice(0, 6)

const big = `${inputCls} !text-base !py-3`

/** /senhas — tirar senha para hoje ou marcar consulta para outro dia, a partir de casa. */
export default function TakeTicket() {
  const navigate = useNavigate()
  const { data, error: offline } = useLive(getOnline)
  const [mine] = useState(myTickets)
  const [form, setForm] = useState({ specialty_id: null, day: null, name: '', bi: '', no_bi: false, birth_date: '', sex: '', phone: '', priority_reason: '' })
  const [askName, setAskName] = useState(false)   // a AGT não deu o nome deste BI
  const [pending, setPending] = useState(null)    // código enviado, à espera
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }))
  const withName = form.no_bi || askName
  const specialty = data?.specialties.find(s => s.id === form.specialty_id)
  const isToday = form.day === today()
  const todayOpen = s => !data.today_closed && s.places > 0
  const free = s => s.days.find(d => d.places > 0)
  const go = patch => { setError(''); setForm(f => ({ ...f, ...patch })) }

  // Android: lê o código do SMS sozinho (o iPhone sugere-o por cima do teclado)
  useEffect(() => {
    if (!pending || !('OTPCredential' in window)) return
    const stop = new AbortController()
    navigator.credentials.get({ otp: { transport: ['sms'] }, signal: stop.signal })
      .then(otp => { if (otp?.code) setCode(codeIn(otp.code)) })
      .catch(() => { /* recusou ou não suporta: escreve-se à mão */ })
    return () => stop.abort()
  }, [pending])

  // Com os 6 números, confirma sozinho (uma vez por código: se estiver errado, espera que o corrijam)
  const tried = useRef('')
  useEffect(() => {
    if (pending && code.length === 6 && !busy && tried.current !== code) confirm()
  }, [code, pending, busy]) // eslint-disable-line react-hooks/exhaustive-deps

  async function paste() {
    setError('')
    try {
      const found = codeIn(await navigator.clipboard.readText())
      if (found.length === 6) setCode(found)
      else setError('Não há um código copiado. Copie-o do SMS e toque outra vez.')
    } catch { setError('O telemóvel não deixou colar. Escreva o código.') }
  }

  async function run(action) {
    setBusy(true)
    setError('')
    try { await action() } catch (err) {
      if (err.response?.data?.need_name) setAskName(true)
      setError(errorMessage(err))
    } finally { setBusy(false) }
  }
  const ask = e => {
    e?.preventDefault()
    run(async () => {
      const { data } = await requestOnline({ ...form, name: withName ? form.name : null, bi: form.no_bi ? null : form.bi, sex: form.sex || null, priority_reason: form.priority_reason || null })
      setPending(data)
      setCode('')
      tried.current = ''
    })
  }
  const confirm = e => {
    e?.preventDefault()
    tried.current = code
    run(async () => {
      const { data } = await confirmOnline({ request: pending.request, code })
      rememberTicket(data)
      navigate(`/senha/${data.token}`, { state: { existing: data.existing } })
    })
  }

  return (
    <PublicShell title="Senhas e marcações">
      {mine.length > 0 && !pending && (
        <Card>
          <p className="font-semibold text-gray-800 mb-3">Neste telemóvel já tem</p>
          <div className="space-y-2">
            {mine.map(t => (
              <Link key={t.token} to={`/senha/${t.token}`} className="flex items-center justify-between rounded-xl bg-sky-50 border border-sky-200 px-4 py-3 font-semibold text-sky-900">
                <span className={t.number ? 'text-xl font-black' : 'font-bold'}>{t.number ?? `Consulta: ${shortDay(t.day)}`}</span>Abrir →
              </Link>
            ))}
          </div>
        </Card>
      )}

      {!data && <Card>{offline ? <ErrorBox>Sem ligação à internet. A tentar de novo…</ErrorBox> : <Spinner />}</Card>}

      {data?.closed && !pending && <Card><Empty icon="🕒">{data.closed}</Empty></Card>}

      {data && !data.closed && !pending && !specialty && (
        <Card title="Para que consulta?">
          <ul className="space-y-2">
            {data.specialties.map(s => (
              <li key={s.id}>
                <button type="button" disabled={!todayOpen(s) && !free(s)} onClick={() => go({ specialty_id: s.id, day: s.days.length ? null : today() })}
                  className="w-full flex items-center justify-between gap-3 text-left rounded-xl border border-gray-200 px-4 py-3.5 enabled:hover:border-sky-400 enabled:hover:bg-sky-50 disabled:bg-gray-50">
                  <span>
                    <span className={`block font-semibold ${todayOpen(s) || free(s) ? 'text-gray-800' : 'text-gray-500'}`}>{s.name}</span>
                    <span className="block text-sm text-gray-500">{s.note ? `Hoje: ${s.note}` : todayOpen(s) ? (s.waiting === 0 ? 'Ninguém à espera' : `${s.waiting} à espera no hospital`) : s.no_clinic ? 'Hoje não há consultas' : data.today_closed ? 'Senhas de hoje fechadas' : 'Hoje já não há senhas'}</span>
                  </span>
                  <span className={`text-sm font-semibold text-right ${todayOpen(s) || free(s) ? 'text-emerald-700' : 'text-gray-500'}`}>
                    {todayOpen(s) ? `Hoje: ${s.places} ${s.places === 1 ? 'senha' : 'senhas'}` : free(s) ? `Marcar: ${shortDay(free(s).day)}` : 'Esgotado'}
                  </span>
                </button>
              </li>
            ))}
            {data.specialties.length === 0 && <Empty>Não há especialidades com senha online.</Empty>}
          </ul>
          {data.today_closed && <p className="text-sm text-gray-700 mt-4">{data.today_closed}</p>}
          <p className="text-sm text-gray-500 mt-4">Quando as senhas online acabam, ainda há senhas na recepção do hospital.</p>
        </Card>
      )}

      {data && !data.closed && !pending && specialty && !form.day && (
        <Card title={`${specialty.name}: para quando?`} action={<button type="button" onClick={() => go({ specialty_id: null })} className="text-sm text-sky-700 font-semibold min-h-[44px] px-2">Mudar</button>}>
          {todayOpen(specialty)
            ? <Button onClick={() => go({ day: today() })} className="w-full !text-base !min-h-[52px]">Tirar senha para hoje</Button>
            : <p className="text-sm text-gray-700 rounded-xl bg-gray-50 border border-gray-200 px-4 py-3">{data.today_closed ?? (specialty.no_clinic ? 'Hoje não há consultas.' : 'Hoje já não há senhas online.')}</p>}
          <p className="font-semibold text-gray-800 mt-6 mb-1">Ou marcar para outro dia</p>
          <DayPicker days={specialty.days} value={null} onChange={day => go({ day })} />
        </Card>
      )}

      {data && !data.closed && !pending && specialty && form.day && (
        <Card title={specialty.name} action={<button type="button" onClick={() => go(specialty.days.length ? { day: null } : { specialty_id: null })} className="text-sm text-sky-700 font-semibold min-h-[44px] px-2">Mudar</button>}>
          <form onSubmit={ask} className="space-y-4">
            <p className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-3 text-sky-900 font-semibold">{isToday ? 'Senha para hoje' : `Consulta: ${longDay(form.day)}`}
              {!isToday && <span className="block text-sm font-normal">Guarda o seu lugar. A senha tira-se no próprio dia.</span>}</p>
            {!form.no_bi && (
              <div>
              <Field label="N.º do BI do paciente" hint={parseBi(form.bi) || !form.bi ? '9 números, 2 letras e 3 números. O nome não é preciso.' : 'Ainda incompleto: 9 números, 2 letras e 3 números'}>
                <input required maxLength={20} autoCapitalize="characters" autoComplete="off" placeholder="001234567BA012" className={`${big} font-mono uppercase`} value={form.bi}
                  onChange={e => { const bi = e.target.value; setAskName(false); setForm(f => ({ ...f, bi })) }} />
              </Field>
              <ScanCard className="w-full mt-2" onRead={card => { setAskName(false); setError(''); setForm(f => ({ ...f, bi: card.bi, name: card.name, sex: card.sex, birth_date: card.birth_date || f.birth_date })) }} />
              </div>
            )}
            <label className="flex items-center gap-3 text-sm text-gray-700 min-h-[44px]">
              <input type="checkbox" className="w-5 h-5 accent-sky-600" checked={form.no_bi} onChange={e => setForm(f => ({ ...f, no_bi: e.target.checked }))} />
              É uma criança que ainda não tem BI
            </label>
            {withName && <Field label="Nome completo do paciente" hint="Como está no documento"><input required maxLength={120} autoComplete="name" className={big} value={form.name} onChange={set('name')} /></Field>}
            <Field label="Data de nascimento do paciente"><input required type="date" max={new Date().toISOString().slice(0, 10)} className={big} value={form.birth_date} onChange={set('birth_date')} /></Field>
            <Field label="Telemóvel" hint="Recebe um SMS com um código para confirmar">
              <input required type="tel" inputMode="tel" autoComplete="tel" maxLength={20} placeholder="923 000 000" className={big} value={form.phone} onChange={set('phone')} />
            </Field>
            <Field label="Atendimento prioritário" hint="É confirmado na triagem">
              <select className={big} value={form.priority_reason} onChange={set('priority_reason')}>
                <option value="">Não</option>
                {PRIORITY_REASONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </Field>
            <ErrorBox>{error}</ErrorBox>
            <Button type="submit" disabled={busy} className="w-full !text-base !min-h-[52px]">{busy ? 'A verificar os dados…' : 'Receber código por SMS'}</Button>
          </form>
        </Card>
      )}

      {pending && (
        <Card title="Escreva o código">
          <form onSubmit={confirm} className="space-y-4">
            <p className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-3 text-sky-900">{isToday ? 'Senha' : `Consulta de ${longDay(form.day)}`} para <strong>{pending.patient}</strong><span className="block text-sm">Se não é esta pessoa, corrija o número do BI.</span></p>
            <p className="text-sm text-gray-600">Enviámos um SMS com 6 números para <strong className="text-gray-900 whitespace-nowrap">{pending.phone.replace(/(\d{3})(?=\d)/g, '$1 ')}</strong>. Vale 10 minutos.</p>
            <input required autoFocus inputMode="numeric" autoComplete="one-time-code" aria-label="Código de 6 números" value={code}
              onChange={e => setCode(codeIn(e.target.value))} className={`${inputCls} !text-3xl !py-4 text-center font-mono tracking-[0.3em]`} />
            {navigator.clipboard?.readText && <Button tone="plain" onClick={paste} className="w-full">📋 Colar código copiado do SMS</Button>}
            {pending.demo_code && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">Modo de teste, nenhum SMS foi enviado. Código: <strong>{pending.demo_code}</strong></p>}
            <ErrorBox>{error}</ErrorBox>
            <Button type="submit" disabled={busy || code.length < 6} className="w-full !text-base !min-h-[52px]">{busy ? 'A confirmar…' : isToday ? 'Tirar a senha' : 'Marcar a consulta'}</Button>
            <div className="flex justify-between">
              <button type="button" onClick={() => { setPending(null); setError('') }} className="text-sm text-sky-700 font-semibold min-h-[44px]">← Corrigir os dados</button>
              <button type="button" disabled={busy} onClick={() => ask()} className="text-sm text-sky-700 font-semibold min-h-[44px]">Enviar outro código</button>
            </div>
          </form>
        </Card>
      )}
    </PublicShell>
  )
}
