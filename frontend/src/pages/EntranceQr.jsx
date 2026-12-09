import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { useConfig } from '../context/ConfigContext'
import { getArrivalCode, errorMessage } from '../services/api'
import Logo from '../components/Logo'
import { Button, ErrorBox, PageTitle, Spinner } from '../components/ui'

/** Folha (ou ecrã) para a entrada: o paciente com senha online lê o código ao chegar. Muda todos os dias. */
export default function EntranceQr() {
  const { hospitalName, hospitalSubtitle } = useConfig()
  const [qr, setQr] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = () => getArrivalCode()
      .then(async ({ data }) => { setQr({ day: data.day, src: await QRCode.toDataURL(`${window.location.origin}/cheguei/${data.code}`, { width: 900, margin: 1 }) }); setError('') })
      .catch(err => setError(errorMessage(err)))
    load()
    const t = setInterval(load, 10 * 60000)   // num ecrã ligado dia e noite, muda sozinho à meia-noite
    return () => clearInterval(t)
  }, [])

  return (
    <>
      <div className="no-print"><PageTitle sub="Imprima e ponha à entrada. Só serve para hoje: amanhã o código é outro."
        action={<Button disabled={!qr} onClick={() => window.print()}>Imprimir</Button>}>QR da entrada</PageTitle></div>
      <ErrorBox>{error}</ErrorBox>
      {!qr && !error && <Spinner />}
      {qr && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 max-w-xl mx-auto p-8 text-center">
          <Logo size={88} />
          <p className="font-bold text-gray-800 mt-2">{hospitalName}</p>
          <p className="text-gray-600">{hospitalSubtitle}</p>
          <h2 className="text-3xl font-black text-sky-800 mt-6">Tirou a senha pela internet?</h2>
          <p className="text-lg text-gray-800 mt-2">Confirme aqui que já chegou. Aponte a câmara do telemóvel ao código.</p>
          <img src={qr.src} alt="Código QR de chegada" className="w-80 max-w-full mx-auto mt-5" />
          <p className="text-gray-600 mt-4">Sem câmara? Diga o número da senha na recepção.</p>
          <p className="text-sm text-gray-500 mt-4">{new Date(`${qr.day}T12:00`).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
      )}
    </>
  )
}
