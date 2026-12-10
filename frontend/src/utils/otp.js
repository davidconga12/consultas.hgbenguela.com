import { useEffect } from 'react'

/** O código dentro do que se colou ou escreveu: só os números, "123 456" ou o SMS inteiro. */
export const codeIn = text => text.match(/(?<!\d)\d{6}(?!\d)/)?.[0] ?? text.replace(/\D/g, '').slice(0, 6)

/** Android: lê o código do SMS sozinho, com autorização (o iPhone sugere-o por cima do teclado). */
export function useSmsCode(waiting, setCode) {
  useEffect(() => {
    if (!waiting || !('OTPCredential' in window)) return
    const stop = new AbortController()
    navigator.credentials.get({ otp: { transport: ['sms'] }, signal: stop.signal })
      .then(otp => { if (otp?.code) setCode(codeIn(otp.code)) })
      .catch(() => { /* recusou ou não suporta: escreve-se à mão */ })
    return () => stop.abort()
  }, [waiting, setCode])
}

/** Lê o código copiado. Devolve os 6 números, ou uma mensagem de erro. */
export async function pastedCode() {
  try {
    const found = codeIn(await navigator.clipboard.readText())
    return found.length === 6 ? { code: found } : { error: 'Não há um código copiado. Copie-o do SMS e toque outra vez.' }
  } catch { return { error: 'O telemóvel não deixou colar. Escreva o código.' } }
}
