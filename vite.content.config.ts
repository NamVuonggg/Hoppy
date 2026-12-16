import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'

/** The area picker: one classic-script file added to the side panel's build output (`dist/select.js`), injected on demand. */
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    copyPublicDir: false,
    lib: { entry: fileURLToPath(new URL('./src/select.ts', import.meta.url)), formats: ['iife'], name: 'hoppy', fileName: () => 'select.js' },
  },
})
