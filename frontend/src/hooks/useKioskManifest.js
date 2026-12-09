import { useEffect } from 'react'

/**
 * Liga um <link rel="manifest"> enquanto o ecrã de quiosque está montado,
 * para que "Instalar app" / "Adicionar ao ecrã inicial" no Android instale
 * ESTE ecrã em ecrã inteiro. O manifest é gerado pelo servidor com o link
 * exacto (ex. /painel?especialidades=1,2), para a TV abrir sempre igual.
 */
export function useKioskManifest() {
  useEffect(() => {
    const start = window.location.pathname + window.location.search
    const link = document.createElement('link')
    link.rel = 'manifest'
    link.href = `/api/v1/kiosk-manifest?start=${encodeURIComponent(start)}`
    document.head.appendChild(link)
    return () => document.head.removeChild(link)
  }, [])
}
