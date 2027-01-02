import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwind from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  plugins: [vue(), tailwind(), viteSingleFile()],
  resolve: { dedupe: ['vue', 'lucide-vue-next'] },
  server: { fs: { allow: ['.', '../src', '../public'] } }
})
