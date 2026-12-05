import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// The public address, used in index.html's link-preview tags. Override with VITE_SITE_URL (.env or the host's settings).
process.env.VITE_SITE_URL ??= 'https://mynudj.com'

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // In development, send /api to the local Rails server (nudj-rails, port 3000) so the browser
  // stays on one origin and no CORS setup is needed. Leave VITE_API_URL unset to use this.
  server: { proxy: { '/api': { target: process.env.API_PROXY_TARGET ?? 'http://localhost:3000', changeOrigin: true } } },
})
