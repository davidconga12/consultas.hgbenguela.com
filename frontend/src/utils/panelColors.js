// Uma cor por especialidade no painel da TV (pela id, a mesma em todas as TVs)
export const PALETTE = ['#38bdf8', '#34d399', '#fbbf24', '#fb7185', '#a78bfa', '#22d3ee', '#fb923c', '#a3e635']
export const colorOf = id => PALETTE[(Number(id) || 0) % PALETTE.length]
