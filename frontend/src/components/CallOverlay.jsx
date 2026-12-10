import { CALL_DURATION } from '../hooks/useCalls'
import { colorOf } from '../utils/panelColors'

// Chamada em ecrã inteiro no painel da TV. Margens em vez de "gap" e posição
// escrita por extenso em vez de "inset": as TVs antigas não os conhecem.
export default function CallOverlay({ call }) {
  const HEX = colorOf(call.specialty_id)
  return (
    <div className="fixed z-[60] flex items-center justify-center p-8"
      style={{ top: 0, left: 0, width: '100%', height: '100%', boxSizing: 'border-box', background: 'rgba(0,0,0,0.88)' }}>
      <div className="w-full max-w-5xl rounded-3xl overflow-hidden animate-fade-in text-center"
        style={{ background: 'linear-gradient(145deg,#1a1f2e,#0d1117)', border: `4px solid ${HEX}`, boxShadow: `0 0 80px ${HEX}66` }}>
        <div className="h-2 w-full" style={{ background: `${HEX}26` }}>
          <div className="h-full animate-shrink-bar" style={{ background: HEX, animationDuration: `${CALL_DURATION}ms` }} />
        </div>
        <div className="px-12 py-10">
          <p className="text-3xl font-black" style={{ color: HEX }}>📢 Senha</p>
          <p className="text-white font-black leading-none mt-5" style={{ fontSize: '9rem' }}>{call.number}</p>
          {call.name && <p className="text-white font-bold text-5xl mt-6">{call.name}</p>}
          <p className="text-2xl mt-10" style={{ color: 'rgba(255,255,255,0.7)' }}>Dirija-se a</p>
          <p className="inline-block mt-3 px-10 py-4 rounded-2xl font-black text-6xl" style={{ background: HEX, color: '#04131d' }}>{call.destination}</p>
        </div>
      </div>
    </div>
  )
}
