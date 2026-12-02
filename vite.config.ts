import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// base './' hace que funcione en GitHub Pages sin importar el nombre del repositorio.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: { importScripts: ['push-sw.js'] },
      includeAssets: ['pwa-192.png', 'pwa-512.png'],
      manifest: {
        name: 'Baños Móviles',
        short_name: 'Baños',
        description: 'Gestión de alquiler de baños químicos',
        lang: 'es',
        display: 'standalone',
        start_url: './',
        scope: './',
        background_color: '#f4f6f8',
        theme_color: '#0f766e',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      }
    })
  ]
})
