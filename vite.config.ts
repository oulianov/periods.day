import path from 'node:path'
import { existsSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'localized-preview-pages',
      configurePreviewServer(server) {
        // Match GitHub Pages, which serves extensionless routes from .html files.
        server.middlewares.use((request, _response, next) => {
          const url = new URL(request.url ?? '/', 'http://localhost')
          let pathname: string
          try {
            pathname = decodeURIComponent(url.pathname).replace(/\/$/, '')
          } catch {
            next()
            return
          }
          if (/^\/[a-z]{2}(?:\/[^/.]+)?$/.test(pathname)) {
            const html = path.join(server.config.root, server.config.build.outDir, `${pathname}.html`)
            if (existsSync(html)) request.url = `${url.pathname.replace(/\/$/, '')}.html${url.search}`
          }
          next()
        })
      },
    },
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    watch: {
      usePolling: true,
    },
  },
})
