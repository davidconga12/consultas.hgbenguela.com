import { createContext, useContext, useState, useCallback } from 'react'

export const ToastContext = createContext(null)

const ICONS = {
  success: '✅',
  error:   '❌',
  info:    'ℹ️',
  warning: '⚠️',
  patient: '🎫',
}

const COLORS = {
  success: 'border-l-green-500 bg-white',
  error:   'border-l-red-500 bg-white',
  info:    'border-l-sky-500 bg-white',
  warning: 'border-l-yellow-500 bg-white',
  patient: 'border-l-sky-500 bg-sky-50',
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const add = useCallback(({ type = 'info', title, message, duration = 4000 }) => {
    const id = Date.now() + Math.random()
    setToasts(prev => [...prev.slice(-4), { id, type, title, message }])
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), duration)
  }, [])

  const remove = (id) => setToasts(prev => prev.filter(t => t.id !== id))

  return (
    <ToastContext.Provider value={{ add }}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 w-80">
        {toasts.map(t => (
          <div key={t.id}
            className={`flex items-start gap-3 border-l-4 rounded-xl shadow-lg px-4 py-3 animate-slide-in ${COLORS[t.type]}`}>
            <span className="text-lg flex-shrink-0 mt-0.5">{ICONS[t.type]}</span>
            <div className="flex-1 min-w-0">
              {t.title && <p className="text-sm font-semibold text-gray-800 leading-tight">{t.title}</p>}
              {t.message && <p className="text-xs text-gray-500 mt-0.5 leading-tight">{t.message}</p>}
            </div>
            <button onClick={() => remove(t.id)} className="text-gray-300 hover:text-gray-500 text-lg leading-none flex-shrink-0">×</button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}
