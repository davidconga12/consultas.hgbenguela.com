// Contas guardadas neste dispositivo para entrar com PIN.
// Cada uma: { id, secret, user_id, name, role_label } — o PIN nunca fica guardado.
const KEY = 'quick_logins'

export function getQuickLogins() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? [] } catch { return [] }
}

function save(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* sem armazenamento */ }
}

export function addQuickLogin(entry) {
  save([...getQuickLogins().filter(q => q.user_id !== entry.user_id), entry])
}

export function removeQuickLogin(id) {
  save(getQuickLogins().filter(q => q.id !== id))
}

export function hasQuickLogin(userId) {
  return getQuickLogins().some(q => q.user_id === userId)
}

const declinedKey = userId => `quick_login_declined_${userId}`
export const pinOfferDeclined = userId => { try { return !!localStorage.getItem(declinedKey(userId)) } catch { return true } }
export const declinePinOffer  = userId => { try { localStorage.setItem(declinedKey(userId), '1') } catch { /* */ } }
