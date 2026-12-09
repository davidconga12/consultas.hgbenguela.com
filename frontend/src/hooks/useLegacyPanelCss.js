import { useEffect } from 'react'

/**
 * Carrega public/panel-legacy.css (Tailwind v3, CSS plano sem @layer/
 * color-mix/oklch) enquanto o painel está montado. Necessário porque o
 * Tailwind v4 (usado no resto da app) exige Chrome 111+; em Chromium mais
 * antigo (ex. Android TV boxes) o browser ignora os blocos @layer e o
 * CSS normal da app fica sem efeito. Carregado depois do CSS principal,
 * por isso sobrepõe-se a ele nos browsers modernos (mesma especificidade,
 * última declaração ganha) sem qualquer diferença visual perceptível.
 */
export function useLegacyPanelCss() {
  useEffect(() => {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = '/panel-legacy.css'
    document.head.appendChild(link)
    return () => document.head.removeChild(link)
  }, [])
}
