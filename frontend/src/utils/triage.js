// Triagem de Manchester — da mais urgente para a menos urgente.
// maxWait: tempo-alvo de atendimento em minutos.
export const TRIAGE = [
  { key: 'vermelho', label: 'Emergente',     hex: '#dc2626', text: '#fff', maxWait: 0   },
  { key: 'laranja',  label: 'Muito urgente', hex: '#ea580c', text: '#fff', maxWait: 10  },
  { key: 'amarelo',  label: 'Urgente',       hex: '#eab308', text: '#111', maxWait: 60  },
  { key: 'verde',    label: 'Pouco urgente', hex: '#16a34a', text: '#fff', maxWait: 120 },
  { key: 'azul',     label: 'Não urgente',   hex: '#2563eb', text: '#fff', maxWait: 240 },
]

export const TRIAGE_MAP = Object.fromEntries(TRIAGE.map(t => [t.key, t]))

export const NO_TRIAGE = { key: '', label: 'Sem triagem', hex: '#6b7280', text: '#fff', maxWait: null }

export function triageOf(p) {
  return TRIAGE_MAP[p?.triage_priority] ?? NO_TRIAGE
}

// Há quantos minutos está à espera (conta desde a chegada ao hospital)
export function waitMinutes(ticket) {
  return Math.max(0, Math.floor((Date.now() - new Date(ticket.arrived_at)) / 60000))
}

// Passou o tempo-alvo da cor?
export function isOverdue(ticket) {
  const t = triageOf(ticket)
  return t.maxWait !== null && waitMinutes(ticket) > t.maxWait
}

export function duration(minutes) {
  if (minutes === null || minutes === undefined) return '—'
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`
}

export const PRIORITY_REASONS = [
  ['gravida', 'Grávida'],
  ['idoso', 'Idoso'],
  ['deficiencia', 'Pessoa com deficiência'],
  ['crianca', 'Com criança de colo'],
]
