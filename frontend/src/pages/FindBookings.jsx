import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { confirmFind, findMine, errorMessage } from '../services/api'
import PublicShell from '../components/PublicShell'
import { Button, Card, Empty, ErrorBox, Field, inputCls } from '../components/ui'
import { Message } from './MyTicket'
import { codeIn, pastedCode, useSmsCode } from '../utils/otp'
import { rememberTicket } from '../utils/myTickets'
import { longDay } from '../utils/days'

/** /minhas-marcacoes — ver as marcações e senhas de um telemóvel, noutro aparelho ou depois de limpar o navegador. */
export default function FindBookings() {
  const [phone, setPhone] = useState('')
  const [pending, setPending] = useState(null)
  const [code, setCode] = useState('')
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const tried = useRef('')
  useSmsCode(!!pending && !list, setCode)

  async function run(action) {
    setBusy(true)
    setError('')
    try { await action() } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) }
  }
  const ask = e => {
    e?.preventDefault()
    run(async () => { const { data } = await findMine(phone); setPending(data); setCode(''); tried.current = '' })
  }
  const see = e => {
    e?.preventDefault()
    tried.current = code
    run(async () => {
      const { data } = await confirmFind({ request: pending.request, code })
      data.forEach(rememberTicket)   // ficam também neste telemóvel
      setList(data)
    })
  }
  useEffect(() => {
    if (pending && !list && code.length === 6 && !busy && tried.current !== code) see()
  }, [code, pending, list, busy]) // eslint-disable-line react-hooks/exhaustive-deps

  if (list) {
    return (
      <PublicShell title="As minhas marcações">
        {list.length === 0
          ? <Message icon="📅" title="Não há marcações com este telemóvel" text="Se marcou na recepção com outro número, fale com a recepção."><Link to="/senhas" className="inline-flex items-center mt-5 min-h-[48px] px-5 rounded-xl bg-sky-600 text-white font-semibold">Marcar consulta</Link></Message>
          : <Card>
              <ul className="space-y-2">
                {list.map(t => (
                  <li key={t.token}>
                    <Link to={`/senha/${t.token}`} className="flex items-center justify-between gap-3 rounded-xl bg-sky-50 border border-sky-200 px-4 py-3 text-sky-900">
                      <span>
                        <span className="block font-bold">{t.specialty}{t.number && ` · ${t.number}`}</span>
                        <span className="block text-sm first-letter:uppercase">{longDay(t.day)} · {t.name}</span>
                      </span>
                      <span className="font-semibold whitespace-nowrap">Abrir →</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="text-sm text-gray-500 mt-4">Em cada uma pode tirar a senha no próprio dia, ou desmarcar.</p>
            </Card>}
      </PublicShell>
    )
  }

  return (
    <PublicShell title="As minhas marcações">
      {!pending && (
        <Card>
          <form onSubmit={ask} className="space-y-4">
            <Field label="Telemóvel usado na marcação" hint="Recebe um SMS com um código, para mais ninguém ver as suas consultas">
              <input required autoFocus type="tel" inputMode="tel" autoComplete="tel" maxLength={20} placeholder="923 000 000" className={`${inputCls} !text-base !py-3`} value={phone} onChange={e => setPhone(e.target.value)} />
            </Field>
            <ErrorBox>{error}</ErrorBox>
            <Button type="submit" disabled={busy} className="w-full !text-base !min-h-[52px]">{busy ? 'A enviar…' : 'Receber código por SMS'}</Button>
          </form>
        </Card>
      )}
      {pending && (
        <Card title="Escreva o código">
          <form onSubmit={see} className="space-y-4">
            <p className="text-sm text-gray-600">Se este telemóvel tiver consultas marcadas, recebe um SMS com 6 números em <strong className="text-gray-900 whitespace-nowrap">{pending.phone.replace(/(\d{3})(?=\d)/g, '$1 ')}</strong>. Vale 10 minutos.</p>
            <input required inputMode="numeric" autoComplete="one-time-code" aria-label="Código de 6 números" value={code}
              onChange={e => setCode(codeIn(e.target.value))} className={`${inputCls} !text-3xl !py-4 text-center font-mono tracking-[0.3em]`} />
            {navigator.clipboard?.readText && <Button tone="plain" className="w-full" onClick={async () => { const r = await pastedCode(); if (r.code) setCode(r.code); else setError(r.error) }}>📋 Colar código copiado do SMS</Button>}
            {pending.demo_code && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">Modo de teste, nenhum SMS foi enviado. Código: <strong>{pending.demo_code}</strong></p>}
            <ErrorBox>{error}</ErrorBox>
            <Button type="submit" disabled={busy || code.length < 6} className="w-full !text-base !min-h-[52px]">{busy ? 'A procurar…' : 'Ver as marcações'}</Button>
            <Empty>Não recebeu nenhum SMS? Então não há marcações com este número. Confirme o número ou fale com a recepção.</Empty>
            <button type="button" onClick={() => { setPending(null); setError('') }} className="text-sm text-sky-700 font-semibold min-h-[44px]">← Outro número</button>
          </form>
        </Card>
      )}
    </PublicShell>
  )
}
