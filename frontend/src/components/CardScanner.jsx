import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { parseCard } from '../utils/bi'
import { Button, ErrorBox, Modal } from './ui'

/** O navegador só dá a câmara em HTTPS (ou no próprio computador). */
const canScan = () => Boolean(navigator.mediaDevices?.getUserMedia)

/** Leitor de QR: o do navegador quando existe (Android), senão o jsQR (iPhone, Windows). */
async function qrReader() {
  if ('BarcodeDetector' in window) {
    const formats = await window.BarcodeDetector.getSupportedFormats().catch(() => [])
    if (formats.includes('qr_code')) {
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] })
      return async video => (await detector.detect(video))[0]?.rawValue
    }
  }
  const { default: jsQR } = await import('jsqr')
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  return async video => {
    const side = Math.min(video.videoWidth, video.videoHeight)
    const size = canvas.width = canvas.height = Math.min(side, 900)
    ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, size, size)
    const code = jsQR(ctx.getImageData(0, 0, size, size).data, size, size)
    // Texto que não está em UTF-8 vem vazio: lê-se dos bytes
    return code && (code.data || new TextDecoder('windows-1252').decode(new Uint8Array(code.binaryData)))
  }
}

function Scanner({ any, onRead, onClose }) {
  const video = useRef(null)
  const [error, setError] = useState('')
  const [other, setOther] = useState(false)
  const read = useEffectEvent((card, text) => onRead(card, text))

  useEffect(() => {
    let stop = false, stream, timer
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } })
      } catch (err) {
        if (!stop) setError(err.name === 'NotAllowedError' ? 'Autorize a câmara nas definições do navegador, ou escreva o número do BI.' : 'Não foi possível abrir a câmara. Escreva o número do BI.')
        return
      }
      if (stop) return stream.getTracks().forEach(t => t.stop())
      video.current.srcObject = stream
      try {
        await video.current.play()
        const scan = await qrReader()
        const tick = async () => {
          if (stop) return
          const text = video.current?.videoWidth ? await scan(video.current).catch(() => null) : null
          if (stop) return
          const card = text && parseCard(text)
          if (card || (any && text)) return read(card, text)
          if (text) setOther(true)
          timer = setTimeout(tick, 200)
        }
        tick()
      } catch {
        if (!stop) setError('Não foi possível ler com a câmara. Escreva o número do BI.')
      }
    }
    start()
    return () => { stop = true; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()) }
  }, [])

  return (
    <Modal title="Ler o cartão do BI" onClose={onClose}>
      {error ? <ErrorBox>{error}</ErrorBox> : (
        <>
          <video ref={video} muted playsInline className="w-full aspect-square object-cover rounded-2xl bg-gray-900" />
          <p aria-live="polite" className="text-sm text-gray-600 mt-3">
            {other ? 'Este código QR não é o de um BI. Aponte para o código do cartão.' : 'Aponte a câmara para o código QR do cartão, de perto e com boa luz.'}
          </p>
        </>
      )}
      <Button tone="plain" className="w-full mt-4" onClick={onClose}>Escrever o número</Button>
    </Modal>
  )
}

/**
 * Botão "Ler cartão": devolve { bi, name, birth_date, sex }, com '' no que o cartão não disser, e o texto do código.
 * `any`: aceita qualquer código QR (a ficha vem null se não for de um BI).
 */
export default function ScanCard({ any, onRead, className = '' }) {
  const [open, setOpen] = useState(false)
  if (!canScan()) return null
  return (
    <>
      <Button tone="plain" className={`whitespace-nowrap ${className}`} onClick={() => setOpen(true)}><span aria-hidden="true">📷</span> Ler cartão</Button>
      {open && <Scanner any={any} onClose={() => setOpen(false)} onRead={(card, text) => { setOpen(false); onRead(card, text) }} />}
    </>
  )
}
