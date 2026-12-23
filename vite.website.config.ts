import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  root: fileURLToPath(new URL('./site', import.meta.url)),
  base: './',
  publicDir: false,
  plugins: [vue()],
  build: {
    outDir: fileURLToPath(new URL('./docs', import.meta.url)),
    emptyOutDir: false,
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL('./site/index.html', import.meta.url)),
        plugins: fileURLToPath(new URL('./site/plugins.html', import.meta.url)),
        guides: fileURLToPath(new URL('./site/guides.html', import.meta.url)),
      },
      output: {
        entryFileNames: 'assets/site/[name]-[hash].js',
        chunkFileNames: 'assets/site/[name]-[hash].js',
        assetFileNames: 'assets/site/[name]-[hash][extname]',
      },
    },
  },
})
