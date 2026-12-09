import { useState, useCallback, useRef, useEffect } from 'react'
import { ConfirmContext } from '../context/confirmContext'

// Janela de confirmação do sistema (em vez do window.confirm do browser,
// que na WebView do quiosque pode nem aparecer)
const TONES = {
  danger:  'bg-red-600 hover:bg-red-700',
  dark:    'bg-gray-800 hover:bg-gray-900',
  primary: 'bg-sky-600 hover:bg-sky-700',
}

export default function ConfirmProvider({ children }) {
  const [dialog, setDialog] = useState(null)  // { title, message, confirmLabel, cancelLabel, tone, icon }
  const resolver = useRef(null)
  const okRef = useRef(null)

  const confirm = useCallback(opts => new Promise(resolve => {
    resolver.current = resolve
    setDialog(typeof opts === 'string' ? { message: opts } : opts)
  }), [])

  const close = useCallback(answer => {
    resolver.current?.(answer)
    resolver.current = null
    setDialog(null)
  }, [])

  useEffect(() => {
    if (!dialog) return
    okRef.current?.focus()
    const onKey = e => { if (e.key === 'Escape') close(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dialog, close])

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {dialog && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center modal-overlay bg-black/50 p-4"
          onClick={() => close(false)}>
          <div role="alertdialog" aria-modal="true" onClick={e => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
            <div className="flex gap-4">
              {dialog.icon && <span className="text-3xl leading-none">{dialog.icon}</span>}
              <div className="flex-1 min-w-0">
                {dialog.title && <h2 className="text-lg font-semibold text-gray-800">{dialog.title}</h2>}
                {dialog.message && <p className="text-sm text-gray-600 mt-1 whitespace-pre-line">{dialog.message}</p>}
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button type="button" onClick={() => close(false)}
                className="flex-1 border rounded-lg py-2.5 text-sm text-gray-600 hover:bg-gray-50">
                {dialog.cancelLabel ?? 'Cancelar'}
              </button>
              <button type="button" ref={okRef} onClick={() => close(true)}
                className={`flex-1 text-white rounded-lg py-2.5 text-sm font-semibold ${TONES[dialog.tone] ?? TONES.primary}`}>
                {dialog.confirmLabel ?? 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  )
}
