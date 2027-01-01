import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { wgslVitePlugin } from 'vgpu/client'
import { fileURLToPath } from 'node:url'

const page = (p) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  plugins: [react(), tailwindcss(), wgslVitePlugin({ minify: true })],
  // The Good Vibes map's counts, from `npm run dev:agi`.
  server: { proxy: { '/agi': { target: 'http://127.0.0.1:8788', rewrite: (path) => path.slice(4) } } },
  build: {
    rollupOptions: {
      input: {
        main: page('./index.html'),
        labs: page('./labs/index.html'),
        fieldnote: page('./labs/fieldnote/index.html'),
        clouds: page('./labs/clouds/index.html'),
        observatory: page('./labs/observatory/index.html'),
        gym: page('./labs/gym/index.html'),
        scrapbook: page('./labs/scrapbook/index.html'),
      },
    },
  },
})
