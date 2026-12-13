import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, resolve(import.meta.dirname, '..'), 'LIVE_API_')
  return {
    plugins: [react()],
    server: {
      strictPort: true,
      proxy: {
        '/api': { target: env.LIVE_API_TARGET || 'http://127.0.0.1:8080', ws: true },
      },
    },
  }
})
