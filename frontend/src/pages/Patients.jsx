import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { createPatient, getPatients, errorMessage } from '../services/api'
import { Avatar, Button, Empty, ErrorBox, PageTitle, Spinner, inputCls } from '../components/ui'
import PatientModal from '../components/PatientModal'
import { EMPTY_PATIENT } from '../utils/patient'

export default function Patients() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    let stale = false
    const t = setTimeout(() => {
      getPatients({ search: search.trim(), page })
        .then(r => { if (!stale) { setResult(r.data); setError('') } })
        .catch(err => { if (!stale) setError(errorMessage(err)) })
    }, 250)
    return () => { stale = true; clearTimeout(t) }
  }, [search, page])

  return (
    <>
      <PageTitle sub={result && `${result.total} ${result.total === 1 ? 'ficha' : 'fichas'}`}
        action={<Button onClick={() => setAdding(true)}>+ Registar paciente</Button>}>Pacientes</PageTitle>
      <div className="relative mb-4">
        <span aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2">🔎</span>
        <input type="search" aria-label="Procurar paciente" placeholder="Nome, telefone, BI ou código" className={`${inputCls} !pl-11 !py-3 shadow-sm`} value={search}
          onChange={e => { setSearch(e.target.value); setPage(1) }} />
      </div>
      <ErrorBox>{error}</ErrorBox>
      {!result && !error && <Spinner />}
      {result && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {result.data.length === 0 && <Empty icon="🔎">{search ? 'Nenhum paciente encontrado.' : 'Ainda não há pacientes registados.'}</Empty>}
          {/* Telemóvel: cartões (a tabela não cabe) */}
          <ul className="md:hidden divide-y divide-gray-100">
            {result.data.map(p => (
              <li key={p.id}>
                <Link to={`/pacientes/${p.id}`} className="px-4 py-3 flex items-center gap-3 active:bg-sky-50">
                  <Avatar name={p.name} />
                  <span className="min-w-0">
                    <span className="block font-semibold text-gray-800 text-sm truncate">{p.name}</span>
                    <span className="block text-xs text-gray-500 mt-0.5">{[p.age !== null && `${p.age} anos`, p.phone].filter(Boolean).join(' · ') || '—'}</span>
                    <span className="block font-mono text-xs text-sky-700 mt-0.5">{p.code}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {result.data.length > 0 && (
            <table className="hidden md:table w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  {['Paciente', 'Idade', 'Telefone', 'BI', 'Código'].map(h => <th key={h} className="px-5 py-3">{h}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-600">
                {result.data.map(p => (
                  <tr key={p.id} onClick={() => navigate(`/pacientes/${p.id}`)} className="hover:bg-sky-50/60 cursor-pointer">
                    <td className="px-5 py-3">
                      <span className="flex items-center gap-3">
                        <Avatar name={p.name} />
                        <Link to={`/pacientes/${p.id}`} onClick={e => e.stopPropagation()} className="font-semibold text-gray-800 hover:text-sky-700">{p.name}</Link>
                      </span>
                    </td>
                    <td className="px-5 whitespace-nowrap">{p.age !== null ? `${p.age} anos` : '—'}</td>
                    <td className="px-5 whitespace-nowrap">{p.phone || '—'}</td>
                    <td className="px-5 font-mono text-xs">{p.bi || '—'}</td>
                    <td className="px-5 font-mono text-xs text-sky-700">{p.code}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
      {result?.last_page > 1 && (
        <div className="flex items-center justify-between mt-4">
          <Button tone="plain" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</Button>
          <span className="text-sm text-gray-600">Página {page} de {result.last_page}</span>
          <Button tone="plain" disabled={page >= result.last_page} onClick={() => setPage(page + 1)}>Seguinte</Button>
        </div>
      )}
      {adding && (
        <PatientModal title="Registar paciente" initial={EMPTY_PATIENT} save={createPatient}
          onClose={() => setAdding(false)} onSaved={p => navigate(`/pacientes/${p.id}`)} />
      )}
    </>
  )
}
