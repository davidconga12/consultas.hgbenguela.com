import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLive } from '../hooks/useLive'
import { confirmOnline, getOnline, requestOnline, errorMessage } from '../services/api'
import ScanCard from '../components/CardScanner'
import PublicShell from '../components/PublicShell'
import { Button, Card, Empty, ErrorBox, Field, Spinner, inputCls } from '../components/ui'
import { parseBi } from '../utils/bi'
import { PRIORITY_REASONS } from '../utils/triage'
import { myTickets, rememberTicket } from '../utils/myTickets'

const big = `${inputCls} !text-base !py-3`

/** /senhas — tirar uma senha para hoje a partir de casa. */
export default function TakeTicket() {
  const navigate = useNavigate()
  const { data, error: offline } = useLive(getOnline)
  const [mine] = useState(myTickets)
  const [form, setForm] = useState({ specialty_id: null, name: '', bi: '', no_bi: false, birth_date: '', sex: '', phone: '', priority_reason: '' })
  const [askName, setAskName] = useState(false)   // a AGT não deu o nome deste BI
  const [pending, setPending] = useState(null)    // código enviado, à espera
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }))
  const withName = form.no_bi || askName
  const specialty = data?.specialties.find(s => s.id === form.specialty_id)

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
    })
  }
  const confirm = e => {
    e.preventDefault()
    run(async () => {
      const { data } = await confirmOnline({ request: pending.request, code })
      rememberTicket(data)
      navigate(`/senha/${data.token}`, { state: { existing: data.existing } })
    })
  }

  return (
    <PublicShell title="Tirar senha para hoje">
      {mine.length > 0 && !pending && (
        <Card>
          <p className="font-semibold text-gray-800 mb-3">Já tem senha neste telemóvel</p>
          <div className="space-y-2">
            {mine.map(t => (
              <Link key={t.token} to={`/senha/${t.token}`} className="flex items-center justify-between rounded-xl bg-sky-50 border border-sky-200 px-4 py-3 font-semibold text-sky-900">
                <span className="text-xl font-black">{t.number}</span>Ver a senha →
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
                <button type="button" disabled={s.places < 1} onClick={() => { setError(''); setForm(f => ({ ...f, specialty_id: s.id })) }}
                  className="w-full flex items-center justify-between gap-3 text-left rounded-xl border border-gray-200 px-4 py-3.5 enabled:hover:border-sky-400 enabled:hover:bg-sky-50 disabled:bg-gray-50">
                  <span>
                    <span className={`block font-semibold ${s.places ? 'text-gray-800' : 'text-gray-500'}`}>{s.name}</span>
                    <span className="block text-sm text-gray-500">{s.note ?? (s.no_clinic ? 'Hoje não há consultas' : s.waiting === 0 ? 'Ninguém à espera' : `${s.waiting} à espera no hospital`)}</span>
                  </span>
                  <span className={`text-sm font-semibold text-right ${s.places ? 'text-emerald-700' : 'text-gray-500'}`}>
                    {s.places ? `${s.places} ${s.places === 1 ? 'senha' : 'senhas'}` : s.no_clinic ? 'Fechado' : 'Esgotado'}
                  </span>
                </button>
              </li>
            ))}
            {data.specialties.length === 0 && <Empty>Hoje não há especialidades com senha online.</Empty>}
          </ul>
          <p className="text-sm text-gray-500 mt-4">Quando as senhas online acabam, ainda há senhas na recepção do hospital.</p>
        </Card>
      )}

      {data && !data.closed && !pending && specialty && (
        <Card title={specialty.name} action={<button type="button" onClick={() => setForm(f => ({ ...f, specialty_id: null }))} className="text-sm text-sky-700 font-semibold min-h-[44px] px-2">Mudar</button>}>
          <form onSubmit={ask} className="space-y-4">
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
            <p className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-3 text-sky-900">Senha para <strong>{pending.patient}</strong><span className="block text-sm">Se não é esta pessoa, corrija o número do BI.</span></p>
            <p className="text-sm text-gray-600">Enviámos um SMS com 6 números para <strong className="text-gray-900 whitespace-nowrap">{pending.phone.replace(/(\d{3})(?=\d)/g, '$1 ')}</strong>. Vale 10 minutos.</p>
            <input required autoFocus inputMode="numeric" autoComplete="one-time-code" aria-label="Código de 6 números" maxLength={6} value={code}
              onChange={e => setCode(e.target.value.replace(/\D/g, ''))} className={`${inputCls} !text-3xl !py-4 text-center font-mono tracking-[0.3em]`} />
            {pending.demo_code && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">Modo de teste, nenhum SMS foi enviado. Código: <strong>{pending.demo_code}</strong></p>}
            <ErrorBox>{error}</ErrorBox>
            <Button type="submit" disabled={busy || code.length < 6} className="w-full !text-base !min-h-[52px]">{busy ? 'A confirmar…' : 'Tirar a senha'}</Button>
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
