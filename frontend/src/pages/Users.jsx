import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useConfirm } from '../hooks/useConfirm'
import { usersApi, revokeUserSessions, errorMessage } from '../services/api'
import { Avatar, Button, Card, ErrorBox, Field, Modal, PageTitle, Spinner, inputCls } from '../components/ui'
import { ROLES } from '../utils/roles'

export default function Users() {
  const { user: me } = useAuth()
  const { add } = useToast()
  const confirm = useConfirm()
  const [users, setUsers] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)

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
      <PageTitle action={<Button onClick={() => setEditing({ name: '', email: '', role: 'recepcao', active: true })}>+ Novo utilizador</Button>}>Utilizadores</PageTitle>
      <ErrorBox>{error}</ErrorBox>
      <Card>
        {!users && !error && <Spinner />}
        <ul className="divide-y divide-gray-100">
          {users?.map(u => (
            <li key={u.id} className="py-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              <Avatar name={u.name} />
              <div className="flex-1 min-w-[11rem]">
                <p className="font-medium text-gray-900">{u.name}{!u.active && <span className="ml-2 text-xs font-semibold text-red-700">Desactivado</span>}</p>
                <p className="text-sm text-gray-600">{u.role_label} · {u.email}</p>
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
  const [form, setForm] = useState({ name: user.name, email: user.email, role: user.role, active: user.active, password: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await (user.id ? usersApi.update(user.id, form) : usersApi.create(form))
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
