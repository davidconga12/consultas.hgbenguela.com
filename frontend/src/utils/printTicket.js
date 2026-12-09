import QRCode from 'qrcode'

import { longDay } from './days'

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

/** Talão da senha, ou da consulta marcada (papel de 80 mm). No quiosque vai pela impressão do Android. */
export async function printTicket(ticket, hospital, subtitle) {
  const booked = !ticket.number
  const at = new Date(ticket.arrived_at).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' })
  // O paciente lê o código e acompanha a vez no telemóvel
  const qr = ticket.token
    ? await QRCode.toDataURL(`${window.location.origin}/senha/${ticket.token}`, { width: 260, margin: 1 }).catch(() => null)
    : null
  const html = `<!doctype html><html lang="pt"><head><meta charset="utf-8"><title>${booked ? 'Consulta marcada' : `Senha ${esc(ticket.number)}`}</title>
<style>@page{size:80mm auto;margin:4mm}body{font-family:Arial,sans-serif;text-align:center;margin:0;color:#000}
p{margin:1mm 0;font-size:11pt}.n{font-size:40pt;font-weight:900;margin:3mm 0}.s{font-size:14pt;font-weight:700}.d{font-size:20pt;font-weight:900;margin:3mm 0}.q{font-size:9pt;margin:0}.f{font-size:9pt;margin-top:4mm}</style></head>
<body><p class="s">${esc(hospital)}</p><p>${esc(subtitle)}</p>${booked ? `<p>Consulta marcada para</p><p class="d">${esc(longDay(ticket.day))}</p>` : `<p class="n">${esc(ticket.number)}</p>`}
<p class="s">${esc(ticket.specialty.name)}</p><p>${esc(ticket.patient.name)}</p>${ticket.priority_label ? `<p>Prioritário: ${esc(ticket.priority_label)}</p>` : ''}
${booked ? '' : `<p>${esc(at)}</p>`}${qr ? `<img src="${qr}" style="width:30mm;margin-top:2mm"><p class="q">${booked ? 'No dia, tire aqui a senha' : 'Acompanhe a sua vez no telemóvel'}</p>` : ''}<p class="f">${booked ? 'A senha tira-se no próprio dia,<br>no telemóvel ou na recepção.' : 'Aguarde a chamada no painel.<br>A ordem depende da triagem.'}</p></body></html>`

  if (typeof window.AndroidKiosk?.printHtml === 'function') return window.AndroidKiosk.printHtml(html, booked ? 'Consulta marcada' : `Senha ${ticket.number}`)

  // Moldura invisível: não é travada pelo bloqueio de janelas do navegador
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0'
  frame.srcdoc = html
  frame.onload = () => {
    frame.contentWindow.print()
    setTimeout(() => frame.remove(), 60000)
  }
  document.body.appendChild(frame)
}
