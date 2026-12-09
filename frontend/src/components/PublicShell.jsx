import { useConfig } from '../context/ConfigContext'
import Logo from './Logo'

/** Moldura das páginas dos pacientes (telemóvel, sem conta). */
export default function PublicShell({ title, children }) {
  const { hospitalName, hospitalSubtitle } = useConfig()
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-gradient-to-br from-sky-800 to-sky-600 text-white px-4 pt-5 pb-20">
        <div className="max-w-lg mx-auto flex items-center gap-3">
          <Logo size={52} className="shadow-lg" />
          <div className="min-w-0">
            <p className="font-bold leading-tight">{hospitalName}</p>
            <p className="text-sm text-sky-100">{hospitalSubtitle}</p>
          </div>
        </div>
        {title && <h1 className="max-w-lg mx-auto text-2xl font-bold mt-6">{title}</h1>}
      </header>
      <main className="w-full max-w-lg mx-auto px-4 -mt-14 pb-8 flex-1 space-y-4">{children}</main>
      <footer className="text-center text-xs text-gray-500 px-4 py-5">Numa urgência não espere pela senha: vá ao Banco de Urgência.</footer>
    </div>
  )
}
