import { useConfig } from '../context/ConfigContext'

/** Logótipo do hospital. Tem letras pretas: fica sempre sobre um quadrado branco. */
export default function Logo({ size = 40, className = '' }) {
  const { logoUrl } = useConfig()
  return (
    <span className={`inline-flex items-center justify-center flex-shrink-0 bg-white overflow-hidden ${className}`}
      style={{ width: size, height: size, borderRadius: size * 0.22, padding: size * 0.06 }}>
      <img src={logoUrl} alt="" className="w-full h-full object-contain" />
    </span>
  )
}
