import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ command, mode }) => {
  // Sem a chave do Reverb a app desliga o tempo real em silêncio: as chamadas
  // não chegam aos painéis nem aos tablets e nada toca. Um build de produção
  // sem ela tem de falhar (VITE_REVERB_APP_KEY em .env.production ou no ambiente).
  if (command === 'build' && mode === 'production') {
    const env = loadEnv(mode, process.cwd(), 'VITE_')
    if (!env.VITE_REVERB_APP_KEY) {
      throw new Error('VITE_REVERB_APP_KEY em falta: o build sairia sem tempo real (chamadas sem som). ' +
        'Defina-a em frontend/.env.production (igual a REVERB_APP_KEY do backend/.env).')
    }
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
    ],
    server: {
      host: true,
      proxy: {
        '/api': {
          target: 'http://localhost:9002',
          changeOrigin: true,
        },
        '/uploads': {
          target: 'http://localhost:9002',
          changeOrigin: true,
        },
        '/storage': {
          target: 'http://localhost:9002',
          changeOrigin: true,
        },
        '/app': {
          target: 'http://localhost:8082',
          changeOrigin: true,
          ws: true,
        },
      },
    },
  }
})
