import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  // Tauri expects a fixed port and must not be cleared between builds
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
  },
})
