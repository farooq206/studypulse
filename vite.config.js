import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // The PDF reader is big and only needed when a file is attached, so it is loaded on demand, not pre-cached.
      workbox: { globIgnores: ['**/pdf.worker*', '**/pdf.min*'] },
      includeAssets: ['favicon.png', 'studypulse-logo.png', 'developer-logo.png', 'developer-mark.png'],
      manifest: {
        name: 'StudyPulse',
        short_name: 'StudyPulse',
        description: 'A calm study and productivity tracker',
        theme_color: '#050a24',
        background_color: '#f7f7fc',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
        ]
      }
    })
  ]
})
