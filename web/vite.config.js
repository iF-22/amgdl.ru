import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: { proxy: { '/api': 'http://127.0.0.1:5080' } },
  build: { outDir: '../wwwroot', emptyOutDir: true, rollupOptions: { input: ['index.html', 'help/index.html', 'preview.html', 'design.html'] } }
})
