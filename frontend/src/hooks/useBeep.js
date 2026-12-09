let ctx = null
let keepaliveTimer = null

async function getCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)()
  if (ctx.state === 'suspended') await ctx.resume()
  return ctx
}

// Play a completely silent buffer every 20s to prevent the browser from
// suspending the AudioContext (needed on kiosk/TV panels with no user input)
function startKeepalive() {
  if (keepaliveTimer) return
  keepaliveTimer = setInterval(async () => {
    if (!ctx) return
    try {
      if (ctx.state === 'suspended') await ctx.resume()
      const buf = ctx.createBuffer(1, 1, ctx.sampleRate)
      const src = ctx.createBufferSource()
      src.buffer = buf
      src.connect(ctx.destination)
      src.start()
    } catch { /* sem efeito: a acção seguinte trata do resto */ }
  }, 20000)
}

// Desbloquear o AudioContext no primeiro toque/clique do utilizador
if (typeof window !== 'undefined') {
  const unlock = () => {
    getCtx().then(startKeepalive)
    window.removeEventListener('touchstart', unlock)
    window.removeEventListener('touchend', unlock)
    window.removeEventListener('click', unlock)
    window.removeEventListener('keydown', unlock)
  }
  window.addEventListener('touchstart', unlock, { passive: true })
  window.addEventListener('touchend',   unlock, { passive: true })
  window.addEventListener('click',      unlock, { passive: true })
  window.addEventListener('keydown',    unlock, { passive: true })
}

async function beep(freq, duration, volume = 0.25) {
  try {
    const c    = await getCtx()
    const osc  = c.createOscillator()
    const gain = c.createGain()
    osc.connect(gain)
    gain.connect(c.destination)
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(volume, c.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration)
    osc.start(c.currentTime)
    osc.stop(c.currentTime + duration)
  } catch { /* sem efeito: a acção seguinte trata do resto */ }
}

export async function playStatusBeep(type) {
  if (type === 'critical') {
    await beep(1046, 0.18, 0.35)
    setTimeout(() => beep(1046, 0.18, 0.35), 250)
  } else {
    await beep(660, 0.22, 0.2)
  }
}

// "Ding-dong" de chamada (duas notas descendentes, como nos sistemas de senhas)
export async function playCallChime() {
  await beep(784, 0.6, 0.35)
  await new Promise(r => setTimeout(r, 450))
  await beep(587, 0.9, 0.35)
  await new Promise(r => setTimeout(r, 700))
}

function pickVoice() {
  const voices = window.speechSynthesis?.getVoices?.() ?? []
  return voices.find(v => v.lang === 'pt-PT')
      ?? voices.find(v => v.lang?.startsWith('pt'))
      ?? null
}

// Dentro da app "Quiosque" (Android) — o WebView não tem voz,
// por isso usa-se o leitor de texto do Android através da ponte nativa
export const kiosk = typeof window !== 'undefined' ? window.AndroidKiosk : undefined

let kioskSeq = 0
const kioskPending = {}
if (kiosk) {
  window.__kioskTtsDone = id => { kioskPending[id]?.(); delete kioskPending[id] }
  // No quiosque o som é permitido sem toque: liga já o áudio e o keepalive
  getCtx().then(startKeepalive).catch(() => {})
}

// Anuncia o texto por voz (Web Speech API). Resolve quando termina.
export function speak(text, { rate = 0.9 } = {}) {
  if (kiosk?.speak) {
    return new Promise(resolve => {
      if (!text.trim()) return resolve()
      const id = `t${++kioskSeq}`
      kioskPending[id] = resolve
      setTimeout(() => { if (kioskPending[id]) { delete kioskPending[id]; resolve() } }, 20000)
      kiosk.speak(text, rate, id)
    })
  }
  return new Promise(resolve => {
    const synth = window.speechSynthesis
    if (!synth || !window.SpeechSynthesisUtterance) return resolve()
    const u = new SpeechSynthesisUtterance(text)
    const voice = pickVoice()
    if (voice) u.voice = voice
    u.lang  = voice?.lang ?? 'pt-PT'
    u.rate  = rate
    u.onend = u.onerror = () => resolve()
    // Alguns browsers não disparam onend — garantia
    setTimeout(resolve, 15000)
    synth.speak(u)
  })
}

// "CAR-012" → "C A R, 12": letra a letra, sem os zeros à esquerda
export function callAnnouncement(call) {
  const [code, n] = call.number.split('-')
  const name = call.name ? `${call.name.replace(/\.$/, '')}. ` : ''
  return `Senha ${code.split('').join(' ')}, ${Number(n)}. ${name}Dirija-se a: ${call.destination}.`
}

export async function announceCall(call) {
  await playCallChime()
  await speak(callAnnouncement(call))
}
