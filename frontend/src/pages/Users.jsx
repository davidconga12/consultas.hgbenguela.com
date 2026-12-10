import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { useConfig } from '../context/ConfigContext'
import { useToast } from '../context/ToastContext'
import { useConfirm } from '../hooks/useConfirm'
import { usersApi, revokeUserSessions, errorMessage } from '../services/api'
import { Avatar, Button, Card, Chip, ErrorBox, Field, Modal, PageTitle, Spinner, inputCls } from '../components/ui'
import { ROLES } from '../utils/roles'

export default function Users() {
  const { user: me } = useAuth()
  const { add } = useToast()
  const confirm = useConfirm()
  const [users, setUsers] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [role, setRole] = useState('')
  const shown = (users ?? []).filter(u => !role || u.role === role)

  const load = () => usersApi.list().then(r => { setUsers(r.data); setError('') }).catch(err => setError(errorMessage(err)))
  useEffect(() => { load() }, [])

  async function run(question, action, done) {
    if (!(await confirm(question))) return
    try {
      await action()
      add({ type: 'success', title: done })
    } catch (err) {
      add({ type: 'error', title: errorMessage(err) })
    }
    load()
  }

  const endSessions = u => run({
    title: `Terminar as sessões de ${u.name}?`, message: 'Sai em todos os aparelhos e os PINs guardados deixam de funcionar.', confirmLabel: 'Terminar sessões',
  }, () => revokeUserSessions(u.id), 'Sessões terminadas')

  const remove = u => run({
    title: `Eliminar ${u.name}?`, message: 'A conta deixa de existir. Os atendimentos que registou ficam no histórico.', confirmLabel: 'Eliminar conta', tone: 'danger',
  }, () => usersApi.remove(u.id), 'Conta eliminada')

  return (
    <>
      <PageTitle action={<Button onClick={() => setEditing({ name: '', email: '', role: role || 'recepcao', active: true, specialties: [] })}>{role === 'medico' ? '+ Novo médico' : '+ Novo utilizador'}</Button>}>Utilizadores</PageTitle>
      <ErrorBox>{error}</ErrorBox>
      <div className="flex gap-2 overflow-x-auto pb-3">
        {[['', 'Todos'], ...ROLES].map(([k, l]) => (
          <Chip key={k} on={role === k} onClick={() => setRole(k)}>{k === 'medico' ? 'Médicos' : l} <strong>{(users ?? []).filter(u => !k || u.role === k).length}</strong></Chip>
        ))}
      </div>
      <Card>
        {!users && !error && <Spinner />}
        <ul className="divide-y divide-gray-100">
          {users && shown.length === 0 && <li className="py-6 text-center text-sm text-gray-500">Ainda não há ninguém com este perfil.</li>}
          {shown.map(u => (
            <li key={u.id} className="py-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              <Avatar name={u.name} />
              <div className="flex-1 min-w-[11rem]">
                <p className="font-medium text-gray-900">{u.name}{!u.active && <span className="ml-2 text-xs font-semibold text-red-700">Desactivado</span>}</p>
                <p className="text-sm text-gray-600">{[u.role_label, u.license, u.email, u.phone].filter(Boolean).join(' · ')}</p>
                {u.role === 'medico' && (
                  <p className="text-sm mt-0.5">{u.specialties.length
                    ? u.specialties.map(s => <span key={s.id} className="inline-block mr-1.5 mt-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 text-xs font-semibold">{s.name}</span>)
                    : <span className="text-amber-800">Sem especialidades: chama todas as do consultório</span>}</p>
                )}
                {u.role === 'medico' && u.specialties.some(s => s.week) && (
                  <p className="text-xs text-gray-600 mt-1">{u.specialties.filter(s => s.week).map(s => `${s.name}: ${['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d, i) => s.week[i] ? `${d} ${s.week[i]}` : null).filter(Boolean).join(', ') || 'nenhum dia'}`).join(' · ')}</p>
                )}
              </div>
              <Button tone="plain" onClick={() => setEditing(u)}>Editar</Button>
              {u.active_sessions > 0 && u.id !== me.id && <Button tone="plain" onClick={() => endSessions(u)}>Terminar sessões</Button>}
              {u.id !== me.id && <Button tone="danger" onClick={() => remove(u)}>Eliminar</Button>}
            </li>
          ))}
        </ul>
      </Card>
      {editing && <UserForm user={editing} self={editing.id === me.id} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load() }} />}
    </>
  )
}

function UserForm({ user, self, onClose, onSaved }) {
  const { specialties } = useConfig()
  const [form, setForm] = useState({
    name: user.name, email: user.email, role: user.role, active: user.active, password: '',
    license: user.license ?? '', phone: user.phone ?? '', specialty_ids: (user.specialties ?? []).map(s => s.id),
    schedule: Object.fromEntries((user.specialties ?? []).filter(s => s.week).map(s => [s.id, s.week])),
  })
  const setDay = (id, i, value) => setForm(f => ({ ...f, schedule: { ...f.schedule, [id]: (f.schedule[id] ?? [0, 0, 0, 0, 0, 0, 0]).map((n, j) => j === i ? value : n) } }))
  const noSchedule = id => setForm(f => { const schedule = { ...f.schedule }; delete schedule[id]; return { ...f, schedule } })
  const toggle = id => setForm(f => ({ ...f, specialty_ids: f.specialty_ids.includes(id) ? f.specialty_ids.filter(x => x !== id) : [...f.specialty_ids, id] }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const body = form.role === 'medico'
        ? {
            ...form, license: form.license.trim() || null, phone: form.phone.trim() || null,
            schedule: Object.fromEntries(form.specialty_ids.filter(id => form.schedule[id]).map(id => [id, form.schedule[id].map(n => Number(n) || 0)])),
          }
        : { ...form, license: null, phone: null, specialty_ids: [], schedule: {} }
      await (user.id ? usersApi.update(user.id, body) : usersApi.create(body))
      onSaved()
    } catch (err) {
      setError(errorMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal title={user.id ? 'Editar utilizador' : 'Novo utilizador'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nome"><input required className={inputCls} value={form.name} onChange={set('name')} /></Field>
        <Field label="Email"><input required type="email" autoComplete="off" className={inputCls} value={form.email} onChange={set('email')} /></Field>
        <Field label={user.id ? 'Senha nova' : 'Senha'} hint={user.id ? 'Deixe vazio para manter. Mudá-la termina as sessões abertas.' : 'Pelo menos 8 caracteres'}>
          <input type="password" autoComplete="new-password" minLength={8} required={!user.id} className={inputCls} value={form.password} onChange={set('password')} />
        </Field>
        <Field label="Perfil" hint={self ? 'Não pode mudar o seu próprio perfil.' : undefined}>
          <select disabled={self} className={inputCls} value={form.role} onChange={set('role')}>
            {ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
        {form.role === 'medico' && (
          <div className="space-y-4 rounded-xl bg-sky-50/60 border border-sky-100 p-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="N.º da Ordem"><input maxLength={30} className={inputCls} value={form.license} onChange={set('license')} /></Field>
              <Field label="Telefone"><input type="tel" maxLength={20} className={inputCls} value={form.phone} onChange={set('phone')} /></Field>
            </div>
            <fieldset>
              <legend className="text-sm font-medium text-gray-700">Especialidades que atende</legend>
              <p className="text-xs text-gray-500 mb-2">Só é chamado para doentes destas. Sem nenhuma, chama todas as do consultório onde estiver.</p>
              <div className="flex flex-wrap gap-2">
                {specialties.filter(s => s.active || form.specialty_ids.includes(s.id)).map(s => (
                  <label key={s.id} className={`inline-flex items-center gap-2 min-h-[40px] px-3 rounded-full border text-sm cursor-pointer ${form.specialty_ids.includes(s.id) ? 'bg-sky-600 border-sky-600 text-white' : 'bg-white border-gray-200 text-gray-700'}`}>
                    <input type="checkbox" className="sr-only" checked={form.specialty_ids.includes(s.id)} onChange={() => toggle(s.id)} />{s.name}
                  </label>
                ))}
              </div>
            </fieldset>
            {form.specialty_ids.length > 0 && (
              <fieldset>
                <legend className="text-sm font-medium text-gray-700">Horário: doentes por dia</legend>
                <p className="text-xs text-gray-500 mb-2">As vagas de cada especialidade passam a ser a soma dos horários dos médicos. 0 = não vem nesse dia.</p>
                <div className="space-y-3">
                  {specialties.filter(s => form.specialty_ids.includes(s.id)).map(s => (
                    <div key={s.id}>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-gray-800">{s.name}</span>
                        {form.schedule[s.id]
                          ? <button type="button" className="text-xs text-sky-700 font-semibold min-h-[32px]" onClick={() => noSchedule(s.id)}>Sem horário</button>
                          : <button type="button" className="text-xs text-sky-700 font-semibold min-h-[32px]" onClick={() => setDay(s.id, 0, 0)}>+ Pôr horário</button>}
                      </div>
                      {form.schedule[s.id] && (
                        <div className="grid grid-cols-7 gap-1">
                          {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d, i) => (
                            <label key={d} className="text-center text-[11px] text-gray-600">{d}
                              <input type="number" min={0} max={200} className={`${inputCls} !px-0.5 !py-1.5 text-center`} value={form.schedule[s.id][i]}
                                onChange={e => setDay(s.id, i, e.target.value)} />
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </fieldset>
            )}
          </div>
        )}
        {!self && (
          <label className="flex items-center gap-3 text-sm min-h-[44px]">
            <input type="checkbox" className="w-5 h-5 accent-sky-700" checked={form.active} onChange={e => setForm(f => ({ ...f, active: e.target.checked }))} />
            Conta activa
          </label>
        )}
        <ErrorBox>{error}</ErrorBox>
        <div className="flex gap-3">
          <Button tone="plain" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving} className="flex-1">Gravar</Button>
        </div>
      </form>
    </Modal>
  )
}
