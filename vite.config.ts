import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { isBrowserKey } from './src/data/supabase-key.ts'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (key && !isBrowserKey(key)) {
    throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY must be a browser publishable or legacy anon key.')
  }
  const proxy = { '/api': process.env.MAHSR_BACKEND_URL ?? 'http://127.0.0.1:8009' }
  return { plugins: [react(), tailwindcss()], server: { proxy }, preview: { proxy } }
})
