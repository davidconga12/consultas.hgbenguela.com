// Dias em texto "2026-12-11", sempre no fuso do hospital
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Luanda' })
export const dateOf = day => new Date(`${day}T12:00`)
export const shiftDay = (day, n) => { const d = dateOf(day); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA') }
/** "quinta-feira, 11 de dezembro" */
export const longDay = day => dateOf(day).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' })
/** "qui, 11 dez" */
export const shortDay = day => dateOf(day).toLocaleDateString('pt-PT', { weekday: 'short', day: 'numeric', month: 'short' }).replaceAll('.', '')
