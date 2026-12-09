/** "001234567 ba 012" → "001234567BA012"; '' se não tiver o formato de um BI. */
export function parseBi(text) {
  const bi = (text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  return /^\d{9}[A-Z]{2}\d{3}$/.test(bi) ? bi : ''
}

/**
 * Lê o texto do código QR do cartão do BI: nome, número, província, nascimento, sexo, estado civil, emissão, validade…
 * Não há documentação oficial do formato, por isso procura-se cada dado pelo seu aspecto e só se devolve o que for claro.
 * Os leitores USB podem juntar ou separar os campos de outra maneira. null se não houver um número de BI.
 */
export function parseCard(text) {
  const t = (text ?? '').toUpperCase().replace(/[^\p{L}\d/.:'-]+/gu, ' ')
  const id = t.match(/(?<!\d)\d{9} ?[A-Z]{2} ?\d{3}(?!\d{3})/)
  if (!id) return null

  const name = t.slice(0, id.index).replace(/^.*NOME( COMPLETO)? ?:/, '').replace(/[^\p{L}' -]/gu, ' ').replace(/\s+/g, ' ').trim()
  const dates = [...t.slice(id.index + id[0].length).matchAll(/(\d{2})[/.-](\d{2})[/.-]((?:19|20)\d{2})/g)].map(([, d, m, y]) => `${y}-${m}-${d}`).sort()
  const sex = t.match(/MASCULINO|FEMININO/)?.[0]

  return {
    bi: parseBi(id[0]),
    name: name.includes(' ') ? properName(name) : '',
    // A mais antiga é a de nascimento; uma data sozinha pode ser a de emissão
    birth_date: dates.length > 1 && !isNaN(Date.parse(dates[0])) ? dates[0] : '',
    sex: sex ? sex[0] : '',
  }
}

const properName = name => name.toLowerCase().replace(/(^|[ '-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/ (De|Da|Do|Dos|Das|E)(?= )/g, w => w.toLowerCase())
