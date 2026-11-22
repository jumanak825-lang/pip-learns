import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Windows: normalize the drive letter so the "@" alias and the Vite root agree.
// Otherwise c:/ and C:/ load the same module twice (two React contexts).
const root = dirname(fileURLToPath(import.meta.url)).replace(/^([a-z]):/, (_, d: string) => `${d.toUpperCase()}:`)

export default defineConfig({
  root,
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': resolve(root, 'src') } },
  build: {
    rollupOptions: {
      input: {
        main: resolve(root, 'index.html'),
        killtest: resolve(root, 'kill-test.html'),
      },
    },
  },
})
