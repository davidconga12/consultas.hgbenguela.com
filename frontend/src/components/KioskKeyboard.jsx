import { useState, useEffect, useRef } from 'react'

/**
 * Teclado no ecrã do próprio sistema, só dentro da app do quiosque (Android).
 * Os campos ficam com inputmode="none", por isso o teclado do Android (com GIFs,
 * emojis, voz e definições) não abre. Estilos em linha: funciona também nos
 * painéis, que usam outra folha de estilos.
 */

const TEXT_TYPES = ['text', 'email', 'password', 'search', 'tel', 'url', 'number', '']
const LETTERS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ç'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
]
const ACCENTS = [
  ['á', 'à', 'â', 'ã', 'é', 'ê', 'í', 'ó', 'ô', 'õ'],
  ['ú', 'ü', 'ç', 'ñ', '"', "'", '(', ')', '!', '?'],
  [',', '.', ':', ';', '/', '-', '_'],
]
const SYMBOLS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['@', '#', '%', '&', '*', '+', '=', '/', '-', '_'],
  ['.', ',', ':', ';', '!', '?', "'"],
]
const DIGITS = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], [',', '0', '⌫']]

const kiosk = typeof window !== 'undefined' && typeof window.AndroidKiosk !== 'undefined'

function isTextField(el) {
  if (!el || el.disabled || el.readOnly) return false
  if (el.tagName === 'TEXTAREA') return true
  return el.tagName === 'INPUT' && TEXT_TYPES.includes((el.getAttribute('type') || '').toLowerCase())
}

function wantsDigits(el) {
  const mode = el.dataset.kbMode || ''
  return el.type === 'number' || el.type === 'tel' || ['numeric', 'decimal', 'tel'].includes(mode)
}

// Sem o teclado do Android: guarda o inputmode original (para saber se é numérico)
function claim(el) {
  if (!isTextField(el) || el.dataset.kbClaimed) return
  el.dataset.kbClaimed = '1'
  el.dataset.kbMode = el.getAttribute('inputmode') || ''
  el.setAttribute('inputmode', 'none')
}

// Escreve como se fosse o teclado: o React só vê a mudança com o evento "input"
function setValue(el, value, caret) {
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
  try { el.setSelectionRange(caret, caret) } catch { /* email/number não têm cursor */ }
}

function edit(el, fn) {
  let start = el.value.length, end = el.value.length
  try { if (el.selectionStart != null) { start = el.selectionStart; end = el.selectionEnd } } catch { /* idem */ }
  const { value, caret } = fn(el.value, start, end)
  setValue(el, value, caret)
}

const insert = (el, text) => edit(el, (v, s, e) => ({ value: v.slice(0, s) + text + v.slice(e), caret: s + text.length }))
const backspace = el => edit(el, (v, s, e) => s !== e
  ? { value: v.slice(0, s) + v.slice(e), caret: s }
  : { value: v.slice(0, Math.max(0, s - 1)) + v.slice(s), caret: Math.max(0, s - 1) })

export default function KioskKeyboard() {
  const [field, setField] = useState(null)
  const [layout, setLayout] = useState('letters')   // letters | accents | symbols
  const [shift, setShift] = useState(false)
  const hideTimer = useRef(null)
  const repeat = useRef(null)
  const fieldRef = useRef(null)
  fieldRef.current = field

  useEffect(() => {
    if (!kiosk) return
    document.querySelectorAll('input, textarea').forEach(claim)
    const obs = new MutationObserver(muts => {
      muts.forEach(m => m.addedNodes.forEach(n => {
        if (n.nodeType !== 1) return
        claim(n)
        n.querySelectorAll?.('input, textarea').forEach(claim)
      }))
      // Campo tirado da página com o foco (passo seguinte, janela fechada): o Chrome não
      // avisa (sem focusout) e o teclado ficava por cima, a tapar botões como "Fechar"
      if (fieldRef.current && !fieldRef.current.isConnected) setField(null)
    })
    obs.observe(document.body, { childList: true, subtree: true })

    const onFocus = e => {
      const el = e.target
      if (!isTextField(el)) return
      clearTimeout(hideTimer.current)
      if (!el.dataset.kbClaimed) {
        // Focado antes de o marcarmos (ex. autoFocus): volta a focar sem o teclado do Android
        claim(el)
        el.blur(); setTimeout(() => el.focus(), 0)
        return
      }
      setField(el)
      setShift(false)
      setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50)
    }
    const onBlur = () => {
      hideTimer.current = setTimeout(() => {
        if (!isTextField(document.activeElement)) setField(null)
      }, 150)
    }
    document.addEventListener('focusin', onFocus)
    document.addEventListener('focusout', onBlur)
    return () => {
      obs.disconnect()
      document.removeEventListener('focusin', onFocus)
      document.removeEventListener('focusout', onBlur)
    }
  }, [])

  // Espaço por baixo da página para o campo não ficar tapado
  useEffect(() => {
    document.body.style.paddingBottom = field ? '300px' : ''
    return () => { document.body.style.paddingBottom = '' }
  }, [field])

  if (!kiosk || !field || !document.contains(field)) return null

  const digitsOnly = wantsDigits(field)
  const press = key => {
    if (key === '⌫') return backspace(field)
    if (key === 'shift') return setShift(s => !s)
    if (key === 'layout')  return setLayout(l => (l === 'symbols' ? 'letters' : 'symbols'))
    if (key === 'accents') return setLayout(l => (l === 'accents' ? 'letters' : 'accents'))
    if (key === 'enter') {
      if (field.tagName === 'TEXTAREA') return insert(field, '\n')
      if (field.form) return field.form.requestSubmit ? field.form.requestSubmit() : field.form.submit()
      return field.blur()
    }
    if (key === 'hide') return field.blur()
    insert(field, shift ? key.toUpperCase() : key)
    if (shift) setShift(false)
  }
  // Toque contínuo no ⌫ apaga seguido
  const startRepeat = key => {
    press(key)
    if (key !== '⌫') return
    repeat.current = setTimeout(function again() { press('⌫'); repeat.current = setTimeout(again, 70) }, 450)
  }
  const stopRepeat = () => clearTimeout(repeat.current)

  const rows = digitsOnly ? DIGITS : layout === 'accents' ? ACCENTS : layout === 'symbols' ? SYMBOLS : LETTERS
  const Key = ({ k, label, flex = 1, tone }) => (
    <button type="button" tabIndex={-1}
      onPointerDown={e => { e.preventDefault(); startRepeat(k) }}
      onPointerUp={stopRepeat} onPointerLeave={stopRepeat}
      style={{ ...S.key, flex, ...(tone === 'dark' ? S.dark : tone === 'blue' ? S.blue : tone === 'on' ? S.on : null) }}>
      {label ?? (shift && k.length === 1 ? k.toUpperCase() : k)}
    </button>
  )

  return (
    <div className="no-print" style={S.wrap} onPointerDown={e => e.preventDefault()}>
      <div style={{ ...S.inner, maxWidth: digitsOnly ? 420 : 1000 }}>
        {rows.map((row, i) => (
          <div key={i} style={S.row}>
            {!digitsOnly && i === 2 && layout === 'letters' && <Key k="shift" label="⇧" flex={1.5} tone={shift ? 'on' : 'dark'} />}
            {row.map(k => <Key key={k} k={k} tone={k === '⌫' ? 'dark' : undefined} />)}
            {!digitsOnly && i === 2 && <Key k="⌫" flex={1.5} tone="dark" />}
          </div>
        ))}
        <div style={S.row}>
          {!digitsOnly && (
            <>
              <Key k="layout" label={layout === 'symbols' ? 'abc' : '?123'} flex={1.5} tone="dark" />
              <Key k="accents" label={layout === 'accents' ? 'abc' : 'áç'} flex={1.2} tone="dark" />
              <Key k="@" />
              <Key k=" " label="espaço" flex={4} />
              <Key k="." />
            </>
          )}
          <Key k="hide" label="⌄" flex={1.2} tone="dark" />
          <Key k="enter" label={field.tagName === 'TEXTAREA' ? '↵' : 'OK'} flex={1.6} tone="blue" />
        </div>
      </div>
    </div>
  )
}

const S = {
  wrap: { position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 2147483000, background: '#d1d5db',
    padding: '8px 6px calc(8px + env(safe-area-inset-bottom))', boxShadow: '0 -4px 16px rgba(0,0,0,0.15)',
    userSelect: 'none', WebkitUserSelect: 'none', touchAction: 'manipulation' },
  inner: { margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 6 },
  row: { display: 'flex', gap: 6 },
  key: { height: 52, minWidth: 0, border: 0, borderRadius: 10, background: '#fff', color: '#111827',
    fontSize: 20, fontWeight: 500, fontFamily: 'system-ui, sans-serif', boxShadow: '0 1px 0 rgba(0,0,0,0.25)',
    cursor: 'pointer', padding: 0 },
  dark: { background: '#9ca3af', color: '#111827', fontSize: 17 },
  on:   { background: '#0284c7', color: '#fff', fontSize: 17 },
  blue: { background: '#0284c7', color: '#fff', fontSize: 17, fontWeight: 600 },
}
