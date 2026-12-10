import axios from 'axios'

const api = axios.create({
  baseURL: '/api/v1',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
})

// Identificador deste navegador, para "só aparelhos autorizados" (Configurações)
function deviceId() {
  let id = localStorage.getItem('vez_device')
  if (!id) {
    const bytes = new Uint8Array(24)
    crypto.getRandomValues(bytes)
    id = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
    localStorage.setItem('vez_device', id)
  }
  return id
}

api.interceptors.request.use(config => {
  const token = localStorage.getItem('auth_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  try { config.headers['X-Device'] = deviceId() } catch { /* sem localStorage: fica bloqueado se estiver ligado */ }
  return config
})

// Ecrãs públicos: uma sessão expirada nunca pode tirar a TV do painel
const PUBLIC = /^\/(login|painel|tv|senhas|minhas-marcacoes|senha\/.*|cheguei\/.*)$/

api.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 403 && err.response.data?.code === 'device_blocked') {
      window.dispatchEvent(new Event('device-blocked'))
    }
    if (err.response?.status === 401) {
      localStorage.removeItem('auth_token')
      localStorage.removeItem('auth_user')
      if (!PUBLIC.test(window.location.pathname)) window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export default api

/** Mensagem do servidor para mostrar à pessoa (a 1.ª regra que falhou, se for um formulário). */
export function errorMessage(err, fallback = 'Não foi possível concluir. Verifique a ligação e tente de novo.') {
  const data = err?.response?.data
  return Object.values(data?.errors ?? {})[0]?.[0] ?? data?.message ?? fallback
}

// Sessão
export const login        = data => api.post('/auth/login', data)
export const logout       = ()   => api.post('/auth/logout')
export const getMe        = ()   => api.get('/auth/me')
export const setOfficeApi = id   => api.put('/auth/office', { office_id: id })

// Entrada rápida com PIN neste dispositivo
export const createQuickLogin = (pin, deviceLabel) => api.post('/auth/quick-logins', { pin, device_label: deviceLabel })
export const pinLogin         = data => api.post('/auth/pin-login', data)
export const forgetQuickLogin = data => api.post('/auth/quick-login/forget', data)
// Entrar com código QR: o ecrã pede e espera; o telemóvel (com sessão) confirma
export const createQrLogin     = ()              => api.post('/auth/qr-login')
export const getQrLogin        = (code, token)   => api.get(`/auth/qr-login/${code}`, { params: { token } })
export const getQrLoginRequest = code            => api.get(`/auth/qr-login/${code}/pedido`)
export const answerQrLogin     = (code, approve) => api.post(`/auth/qr-login/${code}/pedido`, { approve })

// Pacientes
export const getPatients   = params  => api.get('/patients', { params })
export const getPatient    = id      => api.get(`/patients/${id}`)
export const createPatient = data    => api.post('/patients', data)
export const updatePatient = (id, d) => api.put(`/patients/${id}`, d)
export const deletePatient = id      => api.delete(`/patients/${id}`)

// Senhas
export const getTickets   = params    => api.get('/tickets', { params })
export const createTicket = data      => api.post('/tickets', data)
export const callNext     = ()        => api.post('/tickets/next')
export const triageTicket = (id, d)   => api.put(`/tickets/${id}/triage`, d)
// acção: arrive | cancel | requeue | call-triage | recall | start | absent | finish
export const ticketAction = (id, action, data) => api.post(`/tickets/${id}/${action}`, data)

// Senhas online e página da senha (público)
export const getOnline       = ()            => api.get('/online')
export const requestOnline   = data          => api.post('/online/request', data)
export const confirmOnline   = data          => api.post('/online/confirm', data)
export const getOnlineTicket = token         => api.get(`/online/tickets/${token}`)
export const takeBooked      = token         => api.post(`/online/tickets/${token}/take`)
export const arriveOnline    = (token, code) => api.post(`/online/tickets/${token}/arrive`, { code })
export const cancelOnline    = token         => api.post(`/online/tickets/${token}/cancel`)
export const findMine        = phone         => api.post('/online/find', { phone })
export const confirmFind     = data          => api.post('/online/find/confirm', data)
export const getArrivalCode  = ()            => api.get('/arrival-code')

// BI: existe? de quem é? (AGT) · a recepção viu o documento
export const checkBi   = bi => api.post('/bi-check', { bi })
export const markBiSeen = id => api.post(`/patients/${id}/bi-seen`)

// Marcações para outros dias
export const getBookings      = params  => api.get('/bookings', { params })
export const getSpecialtyDays = id      => api.get(`/specialties/${id}/days`)
export const moveBooking      = (id, d) => api.post(`/tickets/${id}/move`, d)

// Vagas
export const getVacancies  = params => api.get('/vacancies', { params })
export const updateVacancy = data   => api.put('/vacancies', data)

// Painel TV
export const getDisplay      = params        => api.get('/display', { params })
export const createTvPairing = ()            => api.post('/tv-pairing')
export const getTvPairing    = (code, token) => api.get(`/tv-pairing/${code}`, { params: { token } })
export const connectTv       = (code, path)  => api.post(`/tv-pairing/${code}`, { path })

// Administração
export const getStatistics      = params => api.get('/statistics', { params })
export const getSettings        = ()     => api.get('/settings')
export const updateSettings     = data   => api.put('/settings', data)
export const deleteLogo         = ()     => api.delete('/settings/logo')
export const uploadLogo         = file   => {
  const fd = new FormData()
  fd.append('logo', file)
  return api.post('/settings/logo', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
}
const crud = path => ({
  list:   ()      => api.get(path),
  create: data    => api.post(path, data),
  update: (id, d) => api.put(`${path}/${id}`, d),
  remove: id      => api.delete(`${path}/${id}`),
})
export const specialtiesApi = crud('/specialties')
export const officesApi     = crud('/offices')
export const usersApi       = crud('/users')
export const revokeUserSessions = id => api.post(`/users/${id}/revoke-sessions`)

// Aparelhos autorizados
export const getDevice  = ()         => api.get('/device')
export const devicesApi = {
  list:    ()         => api.get('/devices'),
  approve: (id, name) => api.put(`/devices/${id}`, { name }),
  remove:  id         => api.delete(`/devices/${id}`),
}
