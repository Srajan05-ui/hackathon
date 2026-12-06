import { expect, test } from '@playwright/test'

test('the language selector changes the FAQ answers in all four languages', async ({ page }) => {
  await page.goto('/assistant')
  await page.getByRole('button', { name: 'Where is my platform?' }).click()
  await expect(page.getByRole('log')).toContainText('platform 2')
  for (const [code, label, question, answer] of [
    ['hi', 'भाषा', 'मेरा प्लेटफ़ॉर्म कहाँ है?', 'प्लेटफ़ॉर्म 2'],
    ['mr', 'भाषा', 'माझा फलाट कुठे आहे?', 'फलाट 2'],
    ['gu', 'ભાષા', 'મારું પ્લેટફોર્મ ક્યાં છે?', 'પ્લેટફોર્મ 2'],
  ]) {
    await page.locator('.language-picker select').selectOption(code)
    await expect(page.getByRole('combobox', { name: label })).toBeVisible()
    await page.getByRole('button', { name: question }).click()
    await expect(page.getByRole('log')).toContainText(answer)
    await expect(page.locator('html')).toHaveAttribute('lang', code)
  }
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'gu')
})

test('speech input fills the text field and speech output uses the selected language', async ({ page }) => {
  await page.addInitScript(() => {
    class Recognition {
      lang = ''
      onresult?: (event: { results: { transcript: string }[][] }) => void
      onend?: () => void
      start() { setTimeout(() => { this.onresult?.({ results: [[{ transcript: 'Where is my coach?' }]] }); this.onend?.() }, 0) }
      stop() { this.onend?.() }
      abort() { this.onend?.() }
    }
    Object.defineProperty(window, 'SpeechRecognition', { value: Recognition })
    Object.defineProperty(window.speechSynthesis, 'speak', { value: (speech: SpeechSynthesisUtterance) => {
      document.body.dataset.spoken = speech.lang
    } })
  })
  await page.goto('/assistant')
  await page.getByRole('button', { name: 'Use microphone' }).click()
  await expect(page.getByLabel('Message')).toHaveValue('Where is my coach?')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('log')).toContainText('C1 4A')
  await page.getByRole('button', { name: 'Speak answer' }).click()
  await expect(page.locator('body')).toHaveAttribute('data-spoken', 'en-IN')
})

test('installed shell serves public station guidance offline without cached private routes', async ({ page, context }) => {
  test.skip(process.env.MAHSR_PWA_E2E !== '1', 'Requires the production Vite preview.')
  await page.goto('/station')
  await expect(page.getByRole('heading', { name: 'Station guide', exact: true })).toBeVisible()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest')
  await context.setOffline(true)
  await page.goto('/station')
  await expect(page.getByRole('heading', { name: 'Walking directions' })).toBeVisible()
  await page.getByRole('checkbox', { name: 'Step-free route' }).check()
  await expect(page.getByText(/Take the lift/).first()).toBeVisible()
  const saved = await page.evaluate(async () => {
    const names = await caches.keys()
    return (await Promise.all(names.map(async name => (await (await caches.open(name)).keys()).map(request => new URL(request.url).pathname)))).flat()
  })
  expect(saved).not.toContain('/ticket')
  expect(saved.some(path => path.startsWith('/api/'))).toBe(false)
  await page.goto('/ticket?booking=example')
  await expect(page.getByRole('heading', { name: 'You’re offline' })).toBeVisible()
})
