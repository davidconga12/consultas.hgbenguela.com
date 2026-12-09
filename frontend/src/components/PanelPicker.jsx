import { useState } from 'react'
import { useConfig } from '../context/ConfigContext'
import { Button, inputCls } from './ui'

/** Escolher o que uma TV mostra. Com `onUse` liga a TV que mostrou o código QR. */
export default function PanelPicker({ onUse, using }) {
  const { specialties } = useConfig()
  const [ids, setIds] = useState([])
  const path = ids.length ? `/painel?especialidades=${ids.join(',')}` : '/painel'

  return (
    <div className="space-y-4">
      {!onUse && (
        <p className="text-sm text-gray-600">
          Na TV, abra <span className="font-mono text-gray-900">{window.location.host}/tv</span> e leia o código com o telemóvel. Ou use o link abaixo.
        </p>
      )}
      <fieldset>
        <legend className="text-sm font-medium text-gray-700 mb-1">Especialidades (nenhuma escolhida = todas)</legend>
        {specialties.filter(s => s.active).map(s => (
          <label key={s.id} className="flex items-center gap-3 text-sm min-h-[40px]">
            <input type="checkbox" className="w-5 h-5 accent-sky-700" checked={ids.includes(s.id)}
              onChange={e => setIds(e.target.checked ? [...ids, s.id] : ids.filter(x => x !== s.id))} />
            {s.name}
          </label>
        ))}
      </fieldset>
      <input readOnly aria-label="Link do painel" className={`${inputCls} font-mono`} value={window.location.origin + path} onFocus={e => e.target.select()} />
      {onUse
        ? <Button disabled={using} onClick={() => onUse(path)}>Ligar esta TV</Button>
        : <Button tone="plain" onClick={() => window.open(path, '_blank', 'noopener')}>Abrir o painel</Button>}
    </div>
  )
}
