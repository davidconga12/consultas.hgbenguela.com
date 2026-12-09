import { useState } from 'react'
import { checkBi, errorMessage } from '../services/api'
import { Button, inputCls } from './ui'

const same = (a, b) => a.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim() === b.toUpperCase().trim()

/** N.º do BI com "Verificar": pergunta ao Portal do Contribuinte (AGT) se existe e de quem é. */
export default function BiField({ value, name, onChange, onName }) {
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)

  async function check() {
    setBusy(true)
    try { setResult((await checkBi(value)).data) } catch (err) { setResult({ error: errorMessage(err) }) } finally { setBusy(false) }
  }

  return (
    <div className="sm:col-span-2">
      <label htmlFor="bi" className="block text-sm font-medium text-gray-700 mb-1">N.º do BI</label>
      <div className="flex gap-2">
        <input id="bi" maxLength={20} autoCapitalize="characters" placeholder="Ou passaporte, cédula" className={`${inputCls} !w-auto flex-1 min-w-0 font-mono uppercase placeholder:font-sans placeholder:normal-case`} value={value}
          onChange={e => { setResult(null); onChange(e.target.value) }} />
        <Button tone="plain" disabled={busy || value.trim().length < 10} onClick={check}>{busy ? '…' : 'Verificar'}</Button>
      </div>
      <div aria-live="polite" className="text-sm mt-1.5">
        {result?.error && <p className="text-red-700">{result.error}</p>}
        {result?.status === 'confirmado' && (
          <p className="text-emerald-800">✓ BI de <strong>{result.name}</strong>
            {!same(name ?? '', result.name) && <button type="button" onClick={() => onName(result.name)} className="block font-semibold text-sky-700 underline min-h-[36px]">Usar este nome</button>}
          </p>
        )}
        {result?.status === 'nao_encontrado' && <p className="text-red-700">Este BI não existe no registo da AGT. Confira com o documento.</p>}
        {result?.status === 'indisponivel' && <p className="text-amber-800">A AGT não está a responder. Confira com o documento.</p>}
        {result?.patient && <p className="text-amber-900 font-medium">Já tem ficha: {result.patient.name} ({result.patient.code}).</p>}
      </div>
    </div>
  )
}
