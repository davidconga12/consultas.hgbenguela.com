import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { getSettings, specialtiesApi } from '../services/api'

const DEFAULTS = {
  hospital_name: 'Hospital Geral de Benguela',
  hospital_subtitle: 'Consultas Externas',
  logo_url: null,
  call_announce_times: 2,
  session_idle_minutes: 60,
  panel_name_mode: 'short',
  panel_notice: '',
  triage_required: true,
  online_enabled: false,
  online_percent: 50,
  online_from: '06:00',
  online_until: '12:00',
  online_days: 30,
  sms_reminder: true,
  devices_only: false,
}

const ConfigContext = createContext(null)

export function ConfigProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULTS)
  const [specialties, setSpecialties] = useState([])

  const reloadSettings = useCallback(() => {
    getSettings().then(({ data }) => setSettings({ ...DEFAULTS, ...data })).catch(() => {})
    specialtiesApi.list().then(({ data }) => setSpecialties(data)).catch(() => {})
  }, [])
  useEffect(() => { reloadSettings() }, [reloadSettings])

  return (
    <ConfigContext.Provider value={{
      settings, setSettings, specialties, reloadSettings,
      hospitalName: settings.hospital_name,
      hospitalSubtitle: settings.hospital_subtitle,
      logoUrl: settings.logo_url || '/logo.png',
      callAnnounceTimes: settings.call_announce_times,
      sessionIdleMinutes: settings.session_idle_minutes,
    }}>
      {children}
    </ConfigContext.Provider>
  )
}

export function useConfig() {
  return useContext(ConfigContext)
}
