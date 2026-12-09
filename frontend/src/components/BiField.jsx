import { useEffect, useEffectEvent, useState } from 'react'
import { checkBi, errorMessage } from '../services/api'
import { parseBi, parseCard } from '../utils/bi'
import ScanCard from './CardScanner'
import { Button, inputCls } from './ui'

const plain = s => (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim()

/**
 * N.º do BI da ficha. Assim que está completo pergunta-se à AGT de quem é e preenche-se o nome;
 * com a câmara ou um leitor USB, o cartão dá também a data de nascimento e o sexo.
 * `onChange` recebe uma função (ficha → ficha). `onUse`: abrir a ficha que já tem este BI.
 */
export default function BiField({ patient, onChange, onUse }) {
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [filled, setFilled] = useState('')             // nome posto por nós: pode ser trocado se o BI mudar
  const [original] = useState(patient.id ? patient.bi : null)
  const text = patient.bi ?? ''
  const bi = parseBi(text)
  const automatic = bi && bi !== original              // ao editar uma ficha não se pergunta outra vez sem pedirem

  async function check(stale = () => false) {
    setBusy(true)
    try {
      const { data } = await checkBi(bi)
      if (stale()) return
      setResult(data)
      if (data.name && !patient.id) {
        onChange(p => (!p.name?.trim() || p.name === filled ? { ...p, name: data.name } : p))
        setFilled(data.name)
      }
    } catch (err) {
      if (!stale()) setResult({ error: errorMessage(err) })
    } finally {
      if (!stale()) setBusy(false)
    }
  }
  const autoCheck = useEffectEvent(check)

  useEffect(() => {
    if (!automatic) return
    let stale = false
    const t = setTimeout(() => autoCheck(() => stale), 300)
    return () => { stale = true; clearTimeout(t) }
  }, [bi, automatic])

  function fill(card) {
    setResult(null)
    // Numa ficha que já existe só se completa o que falta
    const pick = (p, k) => (p.id && p[k]) || card[k] || p[k]
    onChange(p => ({ ...p, bi: card.bi, name: pick(p, 'name'), birth_date: pick(p, 'birth_date'), sex: pick(p, 'sex'), card_expires_at: card.expires_at }))
    setFilled(card.name)
  }
  function type(value) {
    const card = value.length > 20 && parseCard(value)   // leitor USB: escreve o cartão todo de uma vez
    if (card) return fill(card)
    setResult(null)
    setBusy(false)
    onChange(p => ({ ...p, bi: value, card_expires_at: '', name: filled && p.name === filled ? '' : p.name }))
  }

  const known = result?.patient && result.patient.id !== patient.id ? result.patient : null
  // Só um aviso: um BI caducado não impede ninguém de ser atendido
  const expired = patient.card_expires_at && patient.card_expires_at < new Date().toISOString().slice(0, 10)
  return (
    <div className="sm:col-span-2">
      <label htmlFor="bi" className="block text-sm font-medium text-gray-700 mb-1">N.º do BI</label>
      <div className="flex flex-wrap gap-2">
        <input id="bi" autoCapitalize="characters" autoComplete="off" placeholder="Ou passaporte, cédula" className={`${inputCls} !w-auto flex-1 min-w-[11rem] font-mono uppercase placeholder:font-sans placeholder:normal-case`} value={text}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); type(`${text} `) } }}
          onChange={e => type(e.target.value)} />
        <ScanCard onRead={fill} />
        {bi && !busy && (!result || result.error || result.status === 'indisponivel') && <Button tone="plain" onClick={() => check()}>Verificar</Button>}
      </div>
      <div aria-live="polite" className="text-sm mt-1.5">
        {busy && <p className="text-gray-600">A verificar o BI…</p>}
        {result?.error && <p className="text-red-700">{result.error}</p>}
        {expired && <p className="text-amber-800">O BI caducou em {patient.card_expires_at.split('-').reverse().join('/')}. Pode continuar.</p>}
        {known && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-amber-900">Já tem ficha: <strong>{known.name}</strong> ({known.code}).</p>
            {onUse && !patient.id && <Button onClick={() => onUse(known)}>Usar esta ficha</Button>}
          </div>
        )}
        {result?.status === 'confirmado' && (
          <p className="text-emerald-800">✓ BI de <strong>{result.name}</strong>
            {patient.name?.trim() && plain(patient.name) !== plain(result.name) && <button type="button" onClick={() => { onChange(p => ({ ...p, name: result.name })); setFilled(result.name) }} className="block font-semibold text-sky-700 underline min-h-[36px]">Usar este nome</button>}
          </p>
        )}
        {result?.status === 'nao_encontrado' && <p className="text-red-700">Este BI não existe no registo da AGT. Confira com o documento.</p>}
        {result?.status === 'indisponivel' && <p className="text-amber-800">A AGT não está a responder. Escreva o nome e confira com o documento.</p>}
      </div>
    </div>
  )
}
