import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useConfig } from '../context/ConfigContext'
import { useMyOffice } from '../hooks/useMyOffice'
import { useIdleLogout } from '../hooks/useIdleLogout'
import { useAppAutoUpdate } from '../hooks/useAppAutoUpdate'
import { pagesOf } from '../utils/roles'
import Logo from './Logo'
import OfficePicker from './OfficePicker'
import { Avatar } from './ui'

const ROLE_COLOR = {
  admin:      'bg-purple-100 text-purple-700',
  medico:     'bg-emerald-100 text-emerald-700',
  enfermagem: 'bg-sky-100 text-sky-700',
  recepcao:   'bg-blue-100 text-blue-700',
}
const COLLAPSED = 'sidebar_collapsed'

export default function Layout({ children }) {
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const { hospitalName, hospitalSubtitle } = useConfig()
  const { office, chosen } = useMyOffice()
  const [menuOpen, setMenuOpen] = useState(false)
  const [pickOffice, setPickOffice] = useState(false)
  // Menu só com ícones: mais espaço no tablet; fica lembrado neste aparelho
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem(COLLAPSED) === '1' } catch { return false } })
  useIdleLogout()
  useAppAutoUpdate()   // tablets do quiosque: versão nova depois de um deploy

  const usesOffice = user?.role === 'medico' || user?.role === 'admin'
  const mustPick = user?.role === 'medico' && !chosen   // o médico confirma o consultório ao entrar
  const inKiosk = typeof window.AndroidKiosk !== 'undefined'   // sem separadores: o painel abria por cima da app

  function toggle() {
    try { localStorage.setItem(COLLAPSED, collapsed ? '0' : '1') } catch { /* sem armazenamento */ }
    setCollapsed(!collapsed)
  }

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  const menu = compact => {
    const item = `flex items-center rounded-xl text-sm transition-colors min-h-[44px] ${compact ? 'justify-center' : 'gap-3 px-3'}`
    const label = p => <><span className={compact ? 'text-lg' : 'text-base'}>{p.icon}</span>{!compact && p.label}</>
    return (
      <>
        <div className={`flex items-center border-b border-sky-700 py-4 ${compact ? 'justify-center px-2' : 'gap-3 px-4'}`}>
          <Logo size={40} />
          {!compact && (
            <div className="min-w-0">
              <p className="font-bold text-sm leading-tight">{hospitalName}</p>
              <p className="text-xs text-sky-200 mt-0.5">{hospitalSubtitle}</p>
            </div>
          )}
        </div>
        <nav className={`flex-1 py-3 space-y-1 overflow-y-auto ${compact ? 'px-2' : 'px-3'}`}>
          {pagesOf(user?.role).map(p => (
            <NavLink key={p.to} to={p.to} onClick={() => setMenuOpen(false)} title={compact ? p.label : undefined} aria-label={p.label}
              className={({ isActive }) => `${item} ${isActive ? 'bg-white text-sky-700 font-semibold' : 'text-sky-100 hover:bg-white/10'}`}>
              {label(p)}
            </NavLink>
          ))}
          {user?.role !== 'medico' && !inKiosk && (
            <a href="/painel" target="_blank" rel="noopener noreferrer" title={compact ? 'Painel da TV' : undefined} aria-label="Painel da TV"
              className={`${item} text-sky-200 hover:bg-white/10`}>{label({ icon: '📺', label: 'Painel da TV' })}</a>
          )}
        </nav>
        <div className={`border-t border-sky-700 space-y-2 ${compact ? 'p-2 flex flex-col items-center' : 'p-3'}`}>
          {usesOffice && (
            <button onClick={() => { setMenuOpen(false); setPickOffice(true) }} title={`Consultório: ${office?.name ?? 'nenhum'} (mudar)`}
              className={compact ? 'w-11 h-11 rounded-xl bg-white/10 hover:bg-white/20 text-lg' : 'w-full text-left bg-white/10 hover:bg-white/20 rounded-xl px-3 py-2.5 text-xs'}>
              📍{!compact && <> {office ? office.name : 'Sem consultório'} <span className="text-sky-200">· mudar</span></>}
            </button>
          )}
          {compact
            ? <span title={`${user?.name} · ${user?.role_label}`}><Avatar name={user?.name} className="w-10 h-10 text-sm !bg-white" /></span>
            : (
              <div className="flex items-center gap-2.5 px-1">
                <Avatar name={user?.name} className="w-9 h-9 text-xs !bg-white" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{user?.name}</p>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium inline-block ${ROLE_COLOR[user?.role] ?? 'bg-white/10'}`}>{user?.role_label}</span>
                </div>
              </div>
            )}
          <button onClick={handleLogout} title="Sair" aria-label="Sair"
            className={compact ? 'w-11 h-11 rounded-xl bg-white/10 hover:bg-white/20' : 'w-full text-sm bg-white/10 hover:bg-white/20 px-3 py-2.5 rounded-xl text-sky-50'}>
            {compact ? '⏻' : 'Sair'}
          </button>
        </div>
      </>
    )
  }

  return (
    <div className="print-plain min-h-screen bg-gray-50 flex">
      <aside className={`no-print hidden md:flex ${collapsed ? 'w-16' : 'w-56'} bg-sky-800 text-white flex-col shrink-0 shadow-[2px_0_8px_rgba(0,0,0,0.15)] sticky top-0 h-screen self-start z-30 transition-[width] duration-200`}>
        {menu(collapsed)}
        <button onClick={toggle} title={collapsed ? 'Mostrar o menu' : 'Esconder o menu'} aria-label={collapsed ? 'Mostrar o menu' : 'Esconder o menu'}
          className={`border-t border-sky-700 min-h-[44px] flex items-center text-xs text-sky-200 hover:bg-white/10 ${collapsed ? 'justify-center' : 'gap-2 px-6'}`}>
          <span className="text-base leading-none">{collapsed ? '»' : '«'}</span>{!collapsed && 'Esconder o menu'}
        </button>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print md:hidden bg-sky-800 text-white h-14 flex items-center px-3 gap-3 shadow-md sticky top-0 z-40">
          <button onClick={() => setMenuOpen(true)} aria-label="Abrir o menu" className="min-h-[44px] min-w-[44px] text-xl rounded-lg hover:bg-white/10">☰</button>
          <Logo size={32} />
          <span className="font-bold text-sm truncate">{hospitalName}</span>
        </header>
        <main className="flex-1 px-4 py-6 md:px-6">{children}</main>
        <footer className="no-print text-center text-gray-500 text-xs py-3 border-t border-gray-200">{hospitalSubtitle} · {hospitalName}</footer>
      </div>

      {menuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMenuOpen(false)} />
          <aside className="relative w-64 bg-sky-800 text-white flex flex-col h-full shadow-xl">{menu(false)}</aside>
        </div>
      )}

      {(mustPick || pickOffice) && <OfficePicker required={mustPick} onClose={() => setPickOffice(false)} />}
    </div>
  )
}
