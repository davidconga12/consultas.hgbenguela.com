// Botão para sair de um painel TV aberto por engano a partir da app da equipa.
// No quiosque não há separadores nem botão "voltar": sem isto o tablet ficava
// preso no painel. Aparece com sessão iniciada, ou no quiosque quando o painel
// veio de outra página. Nas TVs (primeira página, sem sessão) e nos telemóveis
// das famílias não aparece.
function openedFromApp() {
  const kiosk = typeof window.AndroidKiosk !== 'undefined'
  let loggedIn = false
  try { loggedIn = !!localStorage.getItem('auth_token') } catch { /* sem armazenamento */ }
  return loggedIn || (kiosk && window.history.length > 1)
}

export default function PanelExitButton() {
  if (!openedFromApp()) return null

  function exit() {
    if (window.history.length > 1) window.history.back()
    else window.location.href = '/'
  }

  return (
    <button onClick={exit} aria-label="Sair do painel"
      className="fixed bottom-4 left-4 z-[60] flex items-center gap-2 px-5 py-3 min-h-[48px] rounded-2xl text-lg font-bold text-white shadow-lg"
      style={{ background: 'rgba(15,23,42,0.85)', border: '1px solid rgba(255,255,255,0.35)' }}>
      <span className="text-xl leading-none">✕</span> Sair do painel
    </button>
  )
}
