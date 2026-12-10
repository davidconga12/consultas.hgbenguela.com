import { useState, useEffect } from 'react'
import { useConfig } from '../context/ConfigContext'
import { useToast } from '../context/ToastContext'
import { useConfirm } from '../hooks/useConfirm'
import { deleteLogo, devicesApi, errorMessage, officesApi, specialtiesApi, updateSettings, uploadLogo } from '../services/api'
import { Button, Card, Empty, ErrorBox, Field, Modal, PageTitle, Spinner, inputCls } from '../components/ui'
import PanelPicker from '../components/PanelPicker'

const checkbox = 'w-5 h-5 accent-sky-600 shrink-0'

export default function Settings() {
  const { specialties, reloadSettings } = useConfig()
  return (
    <>
      <PageTitle>Configurações</PageTitle>
      <div className="grid xl:grid-cols-2 gap-5 items-start">
        <CrudCard title="Especialidades" api={specialtiesApi} item="especialidade" onChange={reloadSettings}
          blank={{ name: '', code: '', avg_minutes: 15, week: [30, 30, 30, 30, 30, 0, 0], online: true, active: true }}
          describe={s => `Senhas ${s.code}-001 · ${s.avg_minutes} min por consulta · ${(s.doctor_week ?? s.week).reduce((a, b) => a + b, 0)} vagas por semana${s.doctor_week ? ' (dos horários dos médicos)' : ''}${s.online ? '' : ' · sem senhas online'}`}
          fields={(form, set) => (
            <>
              <Field label="Nome"><input required maxLength={100} className={inputCls} value={form.name} onChange={e => set({ name: e.target.value })} /></Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Sigla da senha" hint="2 a 5 letras">
                  <input required minLength={2} maxLength={5} className={inputCls} value={form.code} onChange={e => set({ code: e.target.value.toUpperCase() })} />
                </Field>
                <Field label="Minutos por consulta" hint="Para estimar a espera">
                  <input required type="number" min={1} max={240} className={inputCls} value={form.avg_minutes} onChange={e => set({ avg_minutes: e.target.value })} />
                </Field>
              </div>
              <fieldset>
                <legend className="text-sm font-medium text-gray-700 mb-1">Vagas em cada dia da semana</legend>
                <div className="grid grid-cols-7 gap-1.5">
                  {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d, i) => (
                    <label key={d} className="text-center text-xs text-gray-600">{d}
                      <input required type="number" min={0} max={1000} className={`${inputCls} !px-1 text-center mt-1`} value={form.week[i]}
                        onChange={e => set({ week: form.week.map((n, j) => j === i ? e.target.value : n) })} />
                    </label>
                  ))}
                </div>
                <p className="text-xs text-gray-500 mt-1">0 = não há consultas. Um dia diferente do normal muda-se em Vagas.</p>
                {form.doctor_week && <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-2">Esta especialidade tem médicos com horário: as vagas vêm da soma deles ({form.doctor_week.join(', ')}). Estes números só contam se nenhum médico tiver horário.</p>}
              </fieldset>
              <label className="flex items-center gap-3 text-sm min-h-[44px]">
                <input type="checkbox" className={checkbox} checked={form.online} onChange={e => set({ online: e.target.checked })} />
                Dar senhas pela internet
              </label>
            </>
          )} />
        <CrudCard title="Consultórios" api={officesApi} item="consultório" masculine
          blank={{ name: '', active: true, specialties: [] }}
          describe={o => o.specialties.map(s => s.name).join(', ') || 'Sem especialidades: não chama ninguém'}
          toPayload={o => ({ name: o.name, active: o.active, specialty_ids: o.specialties.map(s => s.id) })}
          fields={(form, set) => (
            <>
              <Field label="Nome" hint="É o que o painel mostra e diz em voz alta">
                <input required maxLength={100} placeholder="Consultório 5" className={inputCls} value={form.name} onChange={e => set({ name: e.target.value })} />
              </Field>
              <fieldset>
                <legend className="text-sm font-medium text-gray-700 mb-1">Especialidades que atende</legend>
                {specialties.map(s => (
                  <label key={s.id} className="flex items-center gap-3 text-sm min-h-[40px]">
                    <input type="checkbox" className={checkbox} checked={form.specialties.some(x => x.id === s.id)}
                      onChange={e => set({ specialties: e.target.checked ? [...form.specialties, s] : form.specialties.filter(x => x.id !== s.id) })} />
                    {s.name}
                  </label>
                ))}
              </fieldset>
            </>
          )} />
        <General />
        <div className="space-y-5">
          <Devices />
          <OnlineTickets />
          <Card title="Painel da TV"><PanelPicker /></Card>
        </div>
      </div>
    </>
  )
}

function CrudCard({ title, item, masculine, api, blank, describe, fields, toPayload = x => x, onChange }) {
  const { add } = useToast()
  const confirm = useConfirm()
  const [items, setItems] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = () => api.list().then(r => { setItems(r.data); setLoadError('') }).catch(err => setLoadError(errorMessage(err)))
  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const changed = () => { load(); onChange?.() }
  const open = value => { setError(''); setForm(value) }

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await (form.id ? api.update(form.id, toPayload(form)) : api.create(toPayload(form)))
      setForm(null)
      changed()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!(await confirm({ title: `Eliminar ${form.name}?`, confirmLabel: 'Eliminar', tone: 'danger' }))) return
    try {
      await api.remove(form.id)
      add({ type: 'success', title: `${form.name}: ${masculine ? 'eliminado' : 'eliminada'}` })
      setForm(null)
      changed()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <Card title={title} action={<Button tone="plain" onClick={() => open(blank)}>Adicionar</Button>}>
      <ErrorBox>{loadError}</ErrorBox>
      {!items && !loadError && <Spinner />}
      {items?.length === 0 && <Empty>Ainda não há {title.toLowerCase()}.</Empty>}
      <ul className="divide-y divide-gray-100">
        {items?.map(x => (
          <li key={x.id} className="py-3 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className={`font-medium ${x.active ? 'text-gray-900' : 'text-gray-500'}`}>{x.name}{!x.active && (masculine ? ' (desactivado)' : ' (desactivada)')}</p>
              <p className="text-sm text-gray-600">{describe(x)}</p>
            </div>
            <Button tone="plain" onClick={() => open(x)}>Editar</Button>
          </li>
        ))}
      </ul>
      {form && (
        <Modal title={`${form.id ? 'Editar' : masculine ? 'Novo' : 'Nova'} ${item}`} onClose={() => setForm(null)}>
          <form onSubmit={submit} className="space-y-4">
            {fields(form, patch => setForm(f => ({ ...f, ...patch })))}
            <label className="flex items-center gap-3 text-sm min-h-[44px]">
              <input type="checkbox" className={checkbox} checked={form.active} onChange={e => setForm(f => ({ ...f, active: e.target.checked }))} />
              Em funcionamento
            </label>
            <ErrorBox>{error}</ErrorBox>
            <div className="flex gap-3">
              {form.id && <Button tone="danger" onClick={remove}>Eliminar</Button>}
              <Button type="submit" disabled={saving} className="flex-1">Gravar</Button>
            </div>
          </form>
        </Modal>
      )}
    </Card>
  )
}

const GENERAL_KEYS = ['hospital_name', 'hospital_subtitle', 'call_announce_times', 'session_idle_minutes', 'panel_name_mode', 'panel_notice', 'triage_required']

const ago = iso => {
  if (!iso) return 'ainda não usou'
  const min = Math.round((Date.now() - new Date(iso)) / 60000)
  return min < 10 ? 'em uso agora' : min < 60 ? `usado há ${min} min` : min < 1440 ? `usado há ${Math.round(min / 60)} h` : `usado a ${new Date(iso).toLocaleDateString('pt-PT')}`
}

/** Só aparelhos autorizados: o site inteiro fecha aos outros (bom enquanto está em teste). */
function Devices() {
  const { settings, setSettings } = useConfig()
  const { add } = useToast()
  const confirm = useConfirm()
  const [list, setList] = useState(null)
  const [naming, setNaming] = useState(null)
  const [busy, setBusy] = useState(false)
  const on = settings.devices_only
  const load = () => devicesApi.list().then(({ data }) => setList(data)).catch(() => setList([]))
  useEffect(() => {
    load()
    if (!on) return
    const t = setInterval(load, 8000)   // os pedidos novos aparecem sozinhos
    return () => clearInterval(t)
  }, [on])

  async function toggle(value) {
    if (value && !(await confirm({ title: 'Fechar o site aos outros aparelhos?', message: 'Só este aparelho e os que autorizar aqui podem usar o sistema: senhas, marcações, equipa e TV. Os outros vêem um código para pedir autorização.', confirmLabel: 'Fechar' }))) return
    setBusy(true)
    try {
      const { data } = await updateSettings({ devices_only: value })
      setSettings(data)
      add({ type: 'success', title: value ? 'Só os aparelhos autorizados têm acesso' : 'O site está aberto a todos' })
      load()
    } catch (err) {
      add({ type: 'error', title: errorMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  async function remove(d) {
    if (!(await confirm({ title: d.approved ? `Retirar ${d.name}?` : 'Recusar este pedido?', message: d.approved ? 'Deixa de ter acesso ao sistema.' : undefined, confirmLabel: d.approved ? 'Retirar' : 'Recusar', tone: 'danger' }))) return
    try { await devicesApi.remove(d.id); load() } catch (err) { add({ type: 'error', title: errorMessage(err) }) }
  }

  const pending = (list ?? []).filter(d => !d.approved)
  const approved = (list ?? []).filter(d => d.approved)
  return (
    <Card title="Aparelhos autorizados">
      <label className="flex items-start gap-3 text-sm py-2">
        <input type="checkbox" className={checkbox} disabled={busy} checked={on} onChange={e => toggle(e.target.checked)} />
        <span>Só aparelhos autorizados podem usar o sistema
          <span className="block text-xs text-gray-500">Fecha o site todo aos outros (senhas, marcações, equipa e TV). Quem liga fica autorizado.</span></span>
      </label>
      {on && list === null && <Spinner />}
      {on && pending.length > 0 && (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm font-semibold text-amber-900">Pedem autorização</p>
          <p className="text-xs text-amber-800 mb-2">Confira o código no ecrã do aparelho antes de autorizar.</p>
          <ul className="divide-y divide-amber-200">
            {pending.map(d => (
              <li key={d.id} className="py-2 flex items-center gap-3 flex-wrap">
                <span className="font-mono text-lg font-bold tracking-widest text-sky-800">{d.code}</span>
                <span className="text-sm text-gray-700 flex-1 min-w-0">{d.kind}<span className="block text-xs text-gray-500">pedido às {new Date(d.created_at).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}</span></span>
                <Button onClick={() => setNaming(d)}>Autorizar</Button>
                <Button tone="plain" onClick={() => remove(d)}>Recusar</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {approved.length > 0 && (
        <ul className="mt-3 divide-y divide-gray-100">
          {approved.map(d => (
            <li key={d.id} className="py-2.5 flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-emerald-50 flex items-center justify-center" aria-hidden="true">{/Android|iPhone/.test(d.kind) ? '📱' : '💻'}</span>
              <span className="flex-1 min-w-0 text-sm">
                <span className="font-semibold text-gray-800">{d.name}</span>{d.current && <span className="ml-2 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-full px-2 py-0.5">Este aparelho</span>}
                <span className="block text-xs text-gray-500">{d.kind} · {d.current ? 'em uso agora' : ago(d.last_seen_at)}</span>
              </span>
              <button type="button" className="text-xs font-semibold text-sky-700 min-h-[36px] px-2" onClick={() => setNaming(d)}>Nome</button>
              {!d.current && <button type="button" className="text-xs font-semibold text-red-700 min-h-[36px] px-2" onClick={() => remove(d)}>Retirar</button>}
            </li>
          ))}
        </ul>
      )}
      {on && list && pending.length === 0 && <p className="text-xs text-gray-500 mt-3">Para juntar outro aparelho (o seu telefone, a TV), abra o site nele: aparece um código, e o pedido aparece aqui.</p>}
      {naming && <NameDevice device={naming} onClose={() => setNaming(null)} onSaved={() => { setNaming(null); load() }} />}
    </Card>
  )
}

function NameDevice({ device, onClose, onSaved }) {
  const { add } = useToast()
  const [name, setName] = useState(device.name ?? '')
  async function submit(e) {
    e.preventDefault()
    try {
      await devicesApi.approve(device.id, name.trim())
      add({ type: 'success', title: device.approved ? 'Nome gravado' : `${name.trim()} autorizado` })
      onSaved()
    } catch (err) {
      add({ type: 'error', title: errorMessage(err) })
    }
  }
  return (
    <Modal title={device.approved ? 'Nome do aparelho' : `Autorizar ${device.code}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nome" hint={device.kind}>
          <input required autoFocus maxLength={60} placeholder="Telefone do David" className={inputCls} value={name} onChange={e => setName(e.target.value)} />
        </Field>
        <div className="flex gap-2 justify-end">
          <Button tone="plain" onClick={onClose}>Cancelar</Button>
          <Button type="submit">{device.approved ? 'Gravar' : 'Autorizar'}</Button>
        </div>
      </form>
    </Modal>
  )
}

const ONLINE_KEYS = ['online_enabled', 'online_percent', 'online_from', 'online_until', 'online_days', 'sms_reminder']

function OnlineTickets() {
  const { settings, setSettings } = useConfig()
  const { add } = useToast()
  const [edits, setEdits] = useState({})
  const form = { ...settings, ...edits }
  const set = patch => setEdits(e => ({ ...e, ...patch }))

  async function submit(e) {
    e.preventDefault()
    try {
      const { data } = await updateSettings(Object.fromEntries(ONLINE_KEYS.map(k => [k, form[k]])))
      setSettings(data)
      setEdits({})
      add({ type: 'success', title: 'Senhas online gravadas' })
    } catch (err) {
      add({ type: 'error', title: errorMessage(err) })
    }
  }

  return (
    <Card title="Senhas online">
      <form onSubmit={submit} className="space-y-4">
        <label className="flex items-start gap-3 text-sm py-2">
          <input type="checkbox" className={checkbox} checked={form.online_enabled} onChange={e => set({ online_enabled: e.target.checked })} />
          <span>Deixar tirar senhas e marcar consultas pela internet<span className="block text-xs text-gray-500">Em <a className="font-mono text-sky-700 underline" href="/senhas" target="_blank" rel="noopener noreferrer">{window.location.host}/senhas</a></span></span>
        </label>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Senhas do dia abrem às"><input required type="time" className={inputCls} value={form.online_from} onChange={e => set({ online_from: e.target.value })} /></Field>
          <Field label="E fecham às"><input required type="time" className={inputCls} value={form.online_until} onChange={e => set({ online_until: e.target.value })} /></Field>
        </div>
        <Field label="Parte das vagas do dia (%)" hint="O resto fica para quem vem à recepção">
          <input required type="number" min={0} max={100} className={inputCls} value={form.online_percent} onChange={e => set({ online_percent: e.target.value })} />
        </Field>
        <Field label="Marcar consultas até quantos dias antes" hint="0 = só senhas para o próprio dia">
          <input required type="number" min={0} max={90} className={inputCls} value={form.online_days} onChange={e => set({ online_days: e.target.value })} />
        </Field>
        <label className="flex items-start gap-3 text-sm py-2">
          <input type="checkbox" className={checkbox} checked={form.sms_reminder} onChange={e => set({ sms_reminder: e.target.checked })} />
          <span>Lembrar por SMS na véspera<span className="block text-xs text-gray-500">A quem tem consulta marcada, pela internet ou na recepção</span></span>
        </label>
        <Button type="submit">Gravar</Button>
      </form>
    </Card>
  )
}

function General() {
  const { settings, setSettings, logoUrl } = useConfig()
  const { add } = useToast()
  const [edits, setEdits] = useState({})          // só o que foi mudado e ainda não gravado
  const form = { ...settings, ...edits }
  const set = patch => setEdits(e => ({ ...e, ...patch }))

  async function run(action, message) {
    try {
      const { data } = await action()
      setSettings(data)
      add({ type: 'success', title: message })
      return true
    } catch (err) {
      add({ type: 'error', title: errorMessage(err) })
      return false
    }
  }

  async function submit(e) {
    e.preventDefault()
    if (await run(() => updateSettings(Object.fromEntries(GENERAL_KEYS.map(k => [k, form[k]]))), 'Configurações gravadas')) setEdits({})
  }

  function pickLogo(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (file) run(() => uploadLogo(file), 'Logótipo mudado')
  }

  return (
    <Card title="Geral">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nome do hospital"><input required maxLength={100} className={inputCls} value={form.hospital_name} onChange={e => set({ hospital_name: e.target.value })} /></Field>
        <Field label="Serviço"><input maxLength={150} className={inputCls} value={form.hospital_subtitle ?? ''} onChange={e => set({ hospital_subtitle: e.target.value })} /></Field>
        <div className="flex flex-wrap items-center gap-3">
          <img src={logoUrl} alt="Logótipo actual" className="w-14 h-14 object-contain border border-gray-200 rounded-xl p-1" />
          <label className="relative cursor-pointer min-h-[44px] inline-flex items-center px-4 rounded-xl text-sm font-semibold border border-gray-300 hover:bg-gray-50 focus-within:ring-2 ring-sky-400">
            Mudar logótipo
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={pickLogo} />
          </label>
          {settings.logo_url && <Button tone="plain" onClick={() => run(deleteLogo, 'Logótipo retirado')}>Retirar</Button>}
        </div>
        <label className="flex items-start gap-3 text-sm py-2">
          <input type="checkbox" className={checkbox} checked={form.triage_required} onChange={e => set({ triage_required: e.target.checked })} />
          <span>Passar pela triagem antes da consulta<span className="block text-xs text-gray-500">Desligado, a senha entra logo na fila do médico.</span></span>
        </label>
        <Field label="Nome do paciente no painel" hint="O painel é visto por toda a sala de espera">
          <select className={inputCls} value={form.panel_name_mode} onChange={e => set({ panel_name_mode: e.target.value })}>
            <option value="short">Primeiro nome e inicial (Ana S.)</option>
            <option value="none">Só a senha, sem nome</option>
            <option value="full">Nome completo</option>
          </select>
        </Field>
        <Field label="Aviso no painel">
          <input maxLength={300} placeholder="Ex.: Hoje não há Ortopedia" className={inputCls} value={form.panel_notice ?? ''} onChange={e => set({ panel_notice: e.target.value })} />
        </Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Repetições da chamada">
            <input required type="number" min={1} max={5} className={inputCls} value={form.call_announce_times} onChange={e => set({ call_announce_times: e.target.value })} />
          </Field>
          <Field label="Terminar sessão parada (min)" hint="0 = nunca">
            <input required type="number" min={0} max={720} className={inputCls} value={form.session_idle_minutes} onChange={e => set({ session_idle_minutes: e.target.value })} />
          </Field>
        </div>
        <Button type="submit">Gravar</Button>
      </form>
    </Card>
  )
}
