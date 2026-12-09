import { useEffect } from 'react'
import { triageOf, duration, waitMinutes, isOverdue } from '../utils/triage'

export const inputCls = 'w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm bg-white focus:ring-2 focus:ring-sky-300 focus:border-sky-400 focus:outline-none'

const BUTTON = {
  primary: 'bg-sky-600 text-white hover:bg-sky-700 shadow-sm',
  plain:   'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50 hover:border-sky-300',
  danger:  'bg-white text-red-700 border border-gray-200 hover:bg-red-50 hover:border-red-200',
}
export function Button({ tone = 'primary', className = '', ...props }) {
  return <button type="button" {...props}
    className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold transition active:scale-95 disabled:opacity-50 disabled:active:scale-100 ${BUTTON[tone]} ${className}`} />
}

export function Field({ label, hint, className = '', children }) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-sm font-medium text-gray-700 mb-1">{label}</span>
      {children}
      {hint && <span className="block text-xs text-gray-500 mt-1">{hint}</span>}
    </label>
  )
}

export function Card({ title, count, action, className = '', children }) {
  return (
    <section className={`bg-white rounded-2xl shadow-sm border border-gray-100 p-5 ${className}`}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="font-semibold text-gray-700">{title}{count !== undefined && <Count>{count}</Count>}</h2>{action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Count({ children }) {
  return <span className="ml-2 text-xs bg-gray-100 text-gray-600 rounded-full px-2 py-0.5 font-semibold tabular-nums">{children}</span>
}

export function PageTitle({ children, sub, live, action }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">{children}</h1>
        {sub && <p className="text-sm text-gray-500 mt-0.5">{sub}</p>}
        {live !== undefined && <Live at={live} />}
      </div>
      {action}
    </div>
  )
}

/** "Em tempo real · actualizado às …" (useLive devolve a hora em `updatedAt`) */
export function Live({ at }) {
  return (
    <p className="text-xs text-gray-500 flex items-center gap-1.5 mt-1">
      <span className={`w-2 h-2 rounded-full inline-block ${at ? 'bg-green-500 animate-pulse' : 'bg-gray-300'}`} />
      {at ? `Em tempo real · actualizado às ${at.toLocaleTimeString('pt-PT')}` : 'A ligar…'}
    </p>
  )
}

export function Kpi({ label, value, icon, tone, accent }) {
  return (
    <div className="relative overflow-hidden bg-white rounded-2xl shadow-sm border border-gray-100 px-4 sm:px-5 py-4 flex items-center gap-3 sm:gap-4">
      <span className={`absolute inset-y-0 left-0 w-1 ${accent}`} />
      <span className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center text-xl sm:text-2xl flex-shrink-0 ${tone}`}>{icon}</span>
      <div className="min-w-0">
        <p className="text-2xl sm:text-3xl font-bold text-gray-800 leading-none tabular-nums whitespace-nowrap">{value}</p>
        <p className="text-xs font-medium text-gray-500 mt-1 leading-tight">{label}</p>
      </div>
    </div>
  )
}

export function Chip({ on, className = '', ...props }) {
  return <button type="button" aria-pressed={on} {...props}
    className={`flex-shrink-0 inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-full text-sm font-medium border whitespace-nowrap transition-colors ${
      on ? 'bg-sky-600 border-sky-600 text-white shadow-sm' : 'bg-white border-gray-200 text-gray-600 hover:border-sky-300'} ${className}`} />
}

const initials = name => (name ?? '').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()

/** Iniciais num círculo; com `ticket`, na cor da triagem. */
export function Avatar({ name, ticket, className = 'w-10 h-10 text-sm' }) {
  const t = ticket && triageOf(ticket)
  return (
    <span aria-hidden="true" title={t?.label}
      className={`rounded-full flex items-center justify-center font-bold flex-shrink-0 ${t ? '' : 'bg-sky-100 text-sky-800'} ${className}`}
      style={t ? { background: t.hex, color: t.text } : undefined}>{initials(name)}</span>
  )
}

export function Spinner() {
  return (
    <div role="status" aria-label="A carregar" className="flex justify-center py-12">
      <div className="w-10 h-10 rounded-full border-4 border-sky-200 border-t-sky-600 animate-spin" />
    </div>
  )
}

export function ErrorBox({ children }) {
  return children ? <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5 mb-4">{children}</p> : null
}

export function Modal({ title, onClose, wide, children }) {
  useEffect(() => {
    if (!onClose) return
    const onKey = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="modal-overlay fixed inset-0 z-[60] flex justify-center overflow-y-auto bg-black/40 p-4">
      <div role="dialog" aria-modal="true" aria-label={title} className={`bg-white rounded-2xl shadow-xl w-full animate-fade-in ${wide ? 'max-w-2xl' : 'max-w-md'}`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h2 className="text-lg font-semibold text-gray-800">{title}</h2>
          {onClose && <button type="button" onClick={onClose} aria-label="Fechar" className="w-11 h-11 rounded-full text-xl text-gray-500 hover:bg-gray-100 -mr-2">✕</button>}
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  )
}

export function TriageBadge({ ticket }) {
  const t = triageOf(ticket)
  return <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap" style={{ background: t.hex, color: t.text }}>{t.label}</span>
}

export function WaitTime({ ticket }) {
  const late = isOverdue(ticket)
  return <span className={`text-sm whitespace-nowrap tabular-nums ${late ? 'text-red-700 font-semibold' : 'text-gray-500'}`}
    title={late ? 'Passou o tempo recomendado para esta prioridade' : 'Desde que chegou'}>{late ? '⚠ ' : '🕒 '}{duration(waitMinutes(ticket))}</span>
}

/** Linha de uma senha nas listas da equipa. */
export function TicketRow({ ticket, children, showTriage = true, showWait = true }) {
  const p = ticket.patient
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
      <Avatar name={p.name} ticket={showTriage ? ticket : undefined} />
      <div className="flex-1 min-w-[11rem]">
        <p className="font-semibold text-gray-800 leading-tight">{p.name}</p>
        <p className="text-sm text-gray-500 mt-0.5">
          <span className="font-mono font-bold text-sky-800">{ticket.number ?? 'Marcada'}</span>
          {[p.age !== null && `${p.age} anos`, ticket.specialty.name, ticket.priority_label, ticket.source === 'online' && 'online', ticket.absences > 0 && 'já faltou 1 vez']
            .filter(Boolean).map(x => ` · ${x}`)}
        </p>
      </div>
      {showTriage && <TriageBadge ticket={ticket} />}
      {showWait && <WaitTime ticket={ticket} />}
      {children && <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">{children}</div>}
    </li>
  )
}

export function Empty({ icon, children }) {
  return (
    <div className="py-8 text-center">
      {icon && <p className="text-4xl mb-2" aria-hidden="true">{icon}</p>}
      <p className="text-sm text-gray-500">{children}</p>
    </div>
  )
}
