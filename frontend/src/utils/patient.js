export const EMPTY_PATIENT = {
  name: '', bi: '', birth_date: '', sex: '', phone: '', address: '', companion_name: '', companion_phone: '',
  blood_type: '', allergies: '', notes: '',
}

// Não são mostrados à recepção nem enviados por ela
export const CLINICAL_FIELDS = ['blood_type', 'allergies', 'notes']

/** Só os campos da ficha; os vazios vão como null. */
export function cleanPatient(p) {
  return Object.fromEntries(Object.keys(EMPTY_PATIENT).map(k => [k, String(p[k] ?? '').trim() || null]))
}
