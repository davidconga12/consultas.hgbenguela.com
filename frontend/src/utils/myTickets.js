// Senhas tiradas neste telemóvel: permite reabrir a página e confirmar a chegada com o QR da entrada.
const KEY = 'minhas_senhas'

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Luanda' })

export function myTickets() {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]').filter(t => t.day === today()) } catch { return [] }
}

export function rememberTicket({ token, number }) {
  try {
    localStorage.setItem(KEY, JSON.stringify([{ token, number, day: today() }, ...myTickets().filter(t => t.token !== token)].slice(0, 10)))
  } catch { /* sem armazenamento: fica só o endereço da página */ }
}

export function forgetTicket(token) {
  try { localStorage.setItem(KEY, JSON.stringify(myTickets().filter(t => t.token !== token))) } catch { /* idem */ }
}
