import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { arriveOnline, errorMessage } from '../services/api'
import PublicShell from '../components/PublicShell'
import { Button, Card, Spinner } from '../components/ui'
import { Message } from './MyTicket'
import { myTickets } from '../utils/myTickets'
import { today } from '../utils/days'

/** /cheguei/:code — aberto pelo QR da entrada: confirma a chegada das senhas deste telemóvel. */
export default function Arrival() {
  const { code } = useParams()
  const navigate = useNavigate()
  const [tickets] = useState(() => myTickets().filter(t => t.day === today()))
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!tickets.length) return
    let gone = false
    Promise.allSettled(tickets.map(t => arriveOnline(t.token, code))).then(results => {
      if (gone) return
      const ok = results.findIndex(r => r.status === 'fulfilled')
      if (ok >= 0) navigate(`/senha/${tickets[ok].token}`, { replace: true })
      else setError(errorMessage(results[0].reason))
    })
    return () => { gone = true }
  }, [tickets, code, attempt, navigate])

  if (!tickets.length) {
    return (
      <PublicShell>
        <Message icon="🎫" title="Não há senha para hoje neste telemóvel" text="Se tirou a senha ou marcou a consulta noutro telemóvel, dirija-se à recepção.">
          <Link to="/senhas" className="inline-flex items-center mt-5 min-h-[48px] px-5 rounded-xl bg-sky-600 text-white font-semibold">Tirar senha</Link>
        </Message>
      </PublicShell>
    )
  }
  return (
    <PublicShell>
      {error
        ? <Message icon="⚠️" title="A chegada não ficou confirmada" text={error}><Button className="mt-5" onClick={() => { setError(''); setAttempt(a => a + 1) }}>Tentar de novo</Button></Message>
        : <Card><Spinner /><p className="text-center text-gray-600">A confirmar a chegada…</p></Card>}
    </PublicShell>
  )
}
