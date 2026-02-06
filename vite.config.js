import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "robots.txt"],
      manifest: {
        name: "Cooknology",
        short_name: "Cooknology",
        start_url: "/",
        display: "standalone",
        background_color: "#000000",
        theme_color: "#d3b15f",
        icons: [
          {src: "/pwa-192.png", sizes: "192x192", type: "image/png"},
          {src: "/pwa-512.png", sizes: "512x512", type: "image/png"}          
        ]
      }
    })
  ]
});
