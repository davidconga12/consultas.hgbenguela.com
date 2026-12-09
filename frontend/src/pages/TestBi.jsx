import { useState } from 'react'
import { Link } from 'react-router-dom'
import ScanCard from '../components/CardScanner'
import { Button, Card, ErrorBox, Field, PageTitle, inputCls } from '../components/ui'
import { checkBi, errorMessage } from '../services/api'
import { parseBi, parseCard } from '../utils/bi'

const ANSWER = {
  confirmado:     ['bg-emerald-50 border-emerald-200 text-emerald-900', '✓ Este BI existe'],
  nao_encontrado: ['bg-red-50 border-red-200 text-red-800', '✕ Este BI não existe no registo da AGT'],
  indisponivel:   ['bg-amber-50 border-amber-200 text-amber-900', 'A AGT não está a responder. Tente daqui a uns minutos.'],
}

const day = d => d.split('-').reverse().join('/')

/** /testar-bi — experimentar um número ou um cartão, sem criar ficha. */
export default function TestBi() {
  const [text, setText] = useState('')
  const [card, setCard] = useState(null)         // { data, text }: o que veio do código QR
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function check(bi) {
    setBusy(true)
    setError('')
    setResult(null)
    const start = performance.now()
    try {
      const { data } = await checkBi(bi)
      setResult({ ...data, seconds: (performance.now() - start) / 1000 })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  function submit(e) {
    e.preventDefault()
    const read = text.trim().length > 20 ? parseCard(text) : null   // leitor USB
    setCard(read && { data: read, text })
    if (read) setText(read.bi)
    check(read?.bi ?? text)
  }
  function scanned(data, raw) {
    setCard({ data, text: raw })
    setText(data?.bi ?? '')
    setResult(null)
    setError('')
    if (data) check(data.bi)
  }

  const [tone, title] = ANSWER[result?.status] ?? []
  return (
    <>
      <PageTitle sub="Experimente um número ou um cartão. Não cria nenhuma ficha.">Testar BI</PageTitle>
      <div className="max-w-xl space-y-5">
        <Card>
          <form onSubmit={submit} className="space-y-4">
            <Field label="N.º do BI" hint="9 números, 2 letras e 3 números">
              <input required autoFocus autoCapitalize="characters" autoComplete="off" placeholder="001234567BA012" value={text}
                onChange={e => { setText(e.target.value); setResult(null); setError('') }} className={`${inputCls} !text-lg !py-3 font-mono uppercase`} />
            </Field>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={busy || !(parseBi(text) || parseCard(text))} className="flex-1">{busy ? 'A perguntar à AGT…' : 'Testar'}</Button>
              <ScanCard any onRead={scanned} />
            </div>
          </form>
          <div aria-live="polite" className="mt-4 empty:hidden">
            <ErrorBox>{error}</ErrorBox>
            {result && (
              <div className={`rounded-xl border px-4 py-3 ${tone}`}>
                <p className="font-semibold">{title}</p>
                {result.name && <p className="text-xl font-bold mt-1">{result.name}</p>}
                {result.patient && <p className="mt-2 text-sm">Já tem ficha: <Link to={`/pacientes/${result.patient.id}`} className="font-semibold underline">{result.patient.name} ({result.patient.code})</Link></p>}
                <p className="text-sm mt-2">Resposta em {result.seconds.toLocaleString('pt-PT', { maximumFractionDigits: 1 })} s</p>
              </div>
            )}
          </div>
        </Card>
        {card && (
          <Card title="O que o cartão disse">
            {card.data
              ? <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                  {[['BI', card.data.bi], ['Nome', card.data.name], ['Data de nascimento', day(card.data.birth_date)], ['Sexo', { M: 'Masculino', F: 'Feminino' }[card.data.sex]], ['Naturalidade', card.data.birthplace],
                    ['Estado civil', card.data.marital_status], ['Emitido em', day(card.data.issued_at)], ['Válido até', day(card.data.expires_at)], ['Local de emissão', card.data.issued_in]]
                    .map(([k, v]) => <div key={k} className="contents"><dt className="text-gray-500">{k}</dt><dd className="font-semibold text-gray-800">{v || 'não foi lido'}</dd></div>)}
                </dl>
              : <p className="text-sm text-gray-700">Não encontrei um número de BI neste código.</p>}
            <p className="text-sm text-gray-500 mt-4 mb-1">Texto do código QR</p>
            <pre className="text-xs bg-gray-50 border border-gray-200 rounded-xl p-3 whitespace-pre-wrap break-all">{card.text}</pre>
          </Card>
        )}
      </div>
    </>
  )
}
