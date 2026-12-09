import { Button } from './ui'

/** O servidor encontrou fichas parecidas: usar uma delas ou confirmar que é outra pessoa. */
export default function DuplicateWarning({ patients, onUse, useLabel, onCreate, busy }) {
  return (
    <div role="alert" className="rounded-xl bg-amber-50 border border-amber-300 p-4">
      <p className="font-semibold text-amber-950">Já existe uma ficha com este nome. É a mesma pessoa?</p>
      <ul className="mt-3 space-y-2">
        {patients.map(p => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-xl px-3 py-2">
            <span className="text-sm">
              <span className="block font-medium text-gray-900">{p.name}</span>
              <span className="block text-gray-600">{[p.age !== null && `${p.age} anos`, p.phone, p.bi, p.code].filter(Boolean).join(' · ')}</span>
            </span>
            <Button disabled={busy} onClick={() => onUse(p)}>{useLabel}</Button>
          </li>
        ))}
      </ul>
      <Button tone="plain" disabled={busy} className="mt-3 w-full" onClick={onCreate}>Não, é outra pessoa. Criar ficha nova</Button>
    </div>
  )
}
