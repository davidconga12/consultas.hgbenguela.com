import BiField from './BiField'
import { Field, inputCls } from './ui'

/** Campos da ficha. `clinical`: mostra também os dados clínicos (a recepção não os vê). */
export default function PatientForm({ value, onChange, clinical }) {
  const bind = key => ({ className: inputCls, value: value[key] ?? '', onChange: e => onChange({ ...value, [key]: e.target.value }) })
  return (
    <div className="grid sm:grid-cols-2 gap-4">
      <Field label="Nome completo" className="sm:col-span-2"><input required maxLength={255} {...bind('name')} /></Field>
      <Field label="Data de nascimento"><input type="date" max={new Date().toISOString().slice(0, 10)} {...bind('birth_date')} /></Field>
      <Field label="Sexo">
        <select {...bind('sex')}><option value="">—</option><option value="F">Feminino</option><option value="M">Masculino</option></select>
      </Field>
      <Field label="Telefone"><input type="tel" maxLength={20} {...bind('phone')} /></Field>
      <BiField value={value.bi ?? ''} name={value.name} onChange={bi => onChange({ ...value, bi })} onName={name => onChange({ ...value, name })} />
      <Field label="Morada" className="sm:col-span-2"><input maxLength={500} {...bind('address')} /></Field>
      <Field label="Acompanhante"><input maxLength={255} {...bind('companion_name')} /></Field>
      <Field label="Telefone do acompanhante"><input type="tel" maxLength={20} {...bind('companion_phone')} /></Field>
      {clinical && <>
        <Field label="Grupo sanguíneo">
          <select {...bind('blood_type')}><option value="">Não sabe</option>{['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(b => <option key={b}>{b}</option>)}</select>
        </Field>
        <Field label="Alergias"><input maxLength={1000} {...bind('allergies')} /></Field>
        <Field label="Observações" className="sm:col-span-2"><textarea rows={2} maxLength={2000} {...bind('notes')} /></Field>
      </>}
    </div>
  )
}
