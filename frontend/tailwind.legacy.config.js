/**
 * Config isolada do Tailwind v3, usada só para gerar public/panel-legacy.css
 * — um CSS "plano" (sem @layer/color-mix/oklch) para o Painel TV e o Painel
 * de Familiares funcionarem em Chromium antigo (ex. Android TV boxes com
 * Chrome < 111, que não suporta o CSS que a v4 gera). Ver useLegacyPanelCss.
 */
module.exports = {
  content: [
    './src/pages/Panel.jsx',
    './src/pages/TvConnect.jsx',
    './src/components/CallOverlay.jsx',
    './src/components/Logo.jsx',
    './src/components/PanelExitButton.jsx',
  ],
  theme: {
    extend: {},
  },
  plugins: [],
}
