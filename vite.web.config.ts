import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  root: resolve(__dirname, 'src/renderer'),
  base: '/',
  plugins: [
    react(),
    {
      name: 'pi-web-title',
      transformIndexHtml(html) {
        return html.replace('<title>Pi Harness</title>', '<title>pi-web</title>')
      }
    }
  ],
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'src/shared'),
      '@renderer': resolve(__dirname, 'src/renderer/src')
    }
  },
  build: {
    outDir: resolve(__dirname, 'out/web'),
    emptyOutDir: true
  },
  server: {
    host: '127.0.0.1',
    port: Number(process.env.PI_HARNESS_WEB_DEV_PORT ?? 30141),
    strictPort: true,
    proxy: {
      '/api': {
        target: process.env.PI_HARNESS_WEB_BACKEND ?? 'http://127.0.0.1:30142',
        ws: true
      }
    }
  }
})
