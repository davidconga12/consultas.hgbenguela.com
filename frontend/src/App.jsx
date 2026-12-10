import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import ConfirmProvider from './components/ConfirmProvider'
import { ConfigProvider } from './context/ConfigContext'
import ProtectedRoute from './components/ProtectedRoute'
import Layout from './components/Layout'
import KioskKeyboard from './components/KioskKeyboard'
import { homeOf, canOpen } from './utils/roles'
import Login from './pages/Login'
import QrLoginApprove from './pages/QrLoginApprove'
import TvConnect from './pages/TvConnect'
import ConnectTv from './pages/ConnectTv'
import Panel from './pages/Panel'
import Summary from './pages/Summary'
import Reception from './pages/Reception'
import Triage from './pages/Triage'
import Consultation from './pages/Consultation'
import Patients from './pages/Patients'
import PatientDetail from './pages/PatientDetail'
import Users from './pages/Users'
import Settings from './pages/Settings'
import Vacancies from './pages/Vacancies'
import Bookings from './pages/Bookings'
import EntranceQr from './pages/EntranceQr'
import TestBi from './pages/TestBi'
import TakeTicket from './pages/TakeTicket'
import MyTicket from './pages/MyTicket'
import Arrival from './pages/Arrival'
import DeviceGate from './components/DeviceGate'
import FindBookings from './pages/FindBookings'

// Cada perfil abre só os seus ecrãs (o servidor confirma sempre)
function Page({ path, children }) {
  const { user } = useAuth()
  return canOpen(user?.role, path) ? children : <Navigate to={homeOf(user?.role)} replace />
}

const protect = (element, path) => (
  <ProtectedRoute>
    <Layout>{path ? <Page path={path}>{element}</Page> : element}</Layout>
  </ProtectedRoute>
)

function Home() {
  const { user } = useAuth()
  return <Navigate to={homeOf(user?.role)} replace />
}

export default function App() {
  return (
    <AuthProvider>
      <ConfigProvider>
        <ToastProvider>
          <ConfirmProvider>
            <DeviceGate>
            <BrowserRouter>
              {/* Tablets do quiosque: teclado do próprio sistema em vez do do Android */}
              <KioskKeyboard />
              <Routes>
                <Route path="/login"  element={<Login />} />
                <Route path="/painel" element={<Panel />} />
                <Route path="/tv"     element={<TvConnect />} />
                {/* Pacientes: sem conta */}
                <Route path="/senhas"        element={<TakeTicket />} />
                <Route path="/minhas-marcacoes" element={<FindBookings />} />
                <Route path="/senha/:token"  element={<MyTicket />} />
                <Route path="/cheguei/:code" element={<Arrival />} />

                <Route path="/"                element={<ProtectedRoute><Home /></ProtectedRoute>} />
                <Route path="/resumo"          element={protect(<Summary />, '/resumo')} />
                <Route path="/recepcao"        element={protect(<Reception />, '/recepcao')} />
                <Route path="/triagem"         element={protect(<Triage />, '/triagem')} />
                <Route path="/consultorio"     element={protect(<Consultation />, '/consultorio')} />
                <Route path="/pacientes"       element={protect(<Patients />, '/pacientes')} />
                <Route path="/pacientes/:id"   element={protect(<PatientDetail />)} />
                <Route path="/vagas"           element={protect(<Vacancies />, '/vagas')} />
                <Route path="/marcacoes"       element={protect(<Bookings />, '/marcacoes')} />
                <Route path="/qr-entrada"      element={protect(<EntranceQr />, '/qr-entrada')} />
                <Route path="/testar-bi"       element={protect(<TestBi />, '/testar-bi')} />
                <Route path="/utilizadores"    element={protect(<Users />, '/utilizadores')} />
                <Route path="/configuracoes"   element={protect(<Settings />, '/configuracoes')} />
                <Route path="/ligar-tv/:code"  element={protect(<ConnectTv />)} />
                <Route path="/entrar-qr/:code" element={protect(<QrLoginApprove />)} />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
            </DeviceGate>
          </ConfirmProvider>
        </ToastProvider>
      </ConfigProvider>
    </AuthProvider>
  )
}
