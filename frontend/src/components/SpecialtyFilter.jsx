import { useConfig } from '../context/ConfigContext'
import { inputCls } from './ui'

export default function SpecialtyFilter({ value, onChange }) {
  const { specialties } = useConfig()
  return (
    <select aria-label="Especialidade" className={`${inputCls} !w-auto max-w-full`} value={value} onChange={e => onChange(e.target.value)}>
      <option value="">Todas as especialidades</option>
      {specialties.filter(s => s.active).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
    </select>
  )
}
