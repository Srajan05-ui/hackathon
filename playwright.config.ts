import { defineConfig } from '@playwright/test'

const testPort = Number(process.env.MAHSR_E2E_PORT ?? 3000)
const baseURL = `http://127.0.0.1:${testPort}`

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL,
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  webServer: {
    command: process.env.MAHSR_PWA_E2E === '1'
      ? `npm run preview -- --host 127.0.0.1 --port ${testPort} --strictPort`
      : testPort === 3000 ? 'npm run dev' :
      `npx --no-install vite --host 127.0.0.1 --port ${testPort} --strictPort --bypass-lock`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
})
