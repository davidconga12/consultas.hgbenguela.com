// Ecrãs do menu e quem os abre. O primeiro de cada perfil é a sua página inicial.
export const PAGES = [
  { to: '/resumo',        label: 'Resumo',        icon: '📊', roles: ['admin'] },
  { to: '/consultorio',   label: 'Consultório',   icon: '🩺', roles: ['medico', 'admin'] },
  { to: '/triagem',       label: 'Triagem',       icon: '🌡️', roles: ['enfermagem', 'admin'] },
  { to: '/recepcao',      label: 'Recepção',      icon: '🎫', roles: ['recepcao', 'enfermagem', 'admin'] },
  { to: '/pacientes',     label: 'Pacientes',     icon: '🧑', roles: ['recepcao', 'enfermagem', 'admin'] },
  { to: '/marcacoes',     label: 'Marcações',     icon: '🗓️', roles: ['recepcao', 'enfermagem', 'admin'] },
  { to: '/vagas',         label: 'Vagas',         icon: '📅', roles: ['recepcao', 'enfermagem', 'admin'] },
  { to: '/qr-entrada',    label: 'QR da entrada', icon: '📱', roles: ['recepcao', 'enfermagem', 'admin'] },
  { to: '/testar-bi',     label: 'Testar BI',     icon: '🪪', roles: ['recepcao', 'enfermagem', 'admin'] },
  { to: '/utilizadores',  label: 'Utilizadores',  icon: '👥', roles: ['admin'] },
  { to: '/configuracoes', label: 'Configurações', icon: '⚙️', roles: ['admin'] },
]

export const pagesOf = role => PAGES.filter(p => p.roles.includes(role))
export const homeOf  = role => pagesOf(role)[0]?.to ?? '/login'
export const canOpen = (role, path) => pagesOf(role).some(p => p.to === path)

export const ROLES = [['recepcao', 'Recepção'], ['enfermagem', 'Enfermagem'], ['medico', 'Médico'], ['admin', 'Administrador']]
