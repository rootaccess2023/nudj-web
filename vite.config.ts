import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// The public address, used in index.html's link-preview tags. Override with VITE_SITE_URL (.env or the host's settings).
process.env.VITE_SITE_URL ??= 'https://nudj.app'

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
})
