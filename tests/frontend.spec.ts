import { expect, test } from '@playwright/test'

const screens = [
  ['/', 'Your journey. Connected.'],
  ['/login', 'Sign in'],
  ['/register', 'Create an account'],
  ['/dashboard', 'My journey'],
  ['/plan', 'Plan a journey'],
  ['/trains', 'Train results'],
  ['/seats/101', 'Choose your seats'],
  ['/booking', 'Review booking'],
  ['/ticket', 'Digital ticket'],
  ['/track', 'Track train'],
  ['/station', 'Station guide'],
  ['/assistant', 'Travel assistant'],
  ['/profile', 'Passenger profile'],
]

for (const width of [320, 768, 1440]) {
  test(`all screens render without horizontal overflow at ${width}px`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height: 900 })
    for (const [path, heading] of screens) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      const pageWidth = await page.locator('html').evaluate(node => node.scrollWidth)
      expect(pageWidth, path).toBeLessThanOrEqual(width)
    }
    expect(errors).toEqual([])
  })
}

test('guest can validate, search, choose a seat and preview the confirmation', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('combobox', { name: 'To', exact: true }).selectOption('BKC')
  await page.getByRole('button', { name: 'Search trains' }).click()
  await expect(page.getByRole('alert')).toContainText('Choose two different stations.')
  await page.getByRole('combobox', { name: 'To', exact: true }).selectOption('ADI')
  await page.getByRole('button', { name: 'Swap stations' }).click()
  await expect(page.getByRole('combobox', { name: 'From', exact: true })).toHaveValue('ADI')
  await page.getByRole('button', { name: 'Search trains' }).click()
  await expect(page).toHaveURL(/\/trains\?from=ADI&to=BKC/)
  await page.getByRole('combobox', { name: 'Sort by' }).selectOption('fare')
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('Western Express')
  await page.getByRole('link', { name: 'Choose seats' }).first().click()
  await expect(page.getByRole('button', { name: 'C1 1A, window, booked' })).toBeDisabled()
  await page.getByRole('button', { name: 'C1 1B, accessible' }).click()
  await page.getByRole('link', { name: 'Review booking' }).click()
  await expect(page.getByText('Seats: C1 1B')).toBeVisible()
  await page.getByLabel('Passenger 1 name').fill('Demo Rider')
  await page.getByRole('button', { name: 'Preview confirmation' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Preview confirmation' }).click()
  await page.getByRole('link', { name: 'Open sample ticket' }).click()
  await expect(page.getByText('DEMO-1042')).toBeVisible()
})

test('mobile navigation connects dashboard and station facilities', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('link', { name: 'My journey' }).click()
  await expect(page.getByRole('button', { name: 'Open navigation' })).toHaveAttribute('aria-expanded', 'false')
  await page.getByRole('link', { name: 'Explore station' }).click()
  await page.getByRole('button', { name: 'Accessible lift' }).click()
  await expect(page.getByText('Near security')).toBeVisible()
})

test('mock account and assistant interactions stay usable', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill('passenger@example.com')
  await page.getByLabel('Password').fill('mock-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByRole('link', { name: 'Open sample dashboard' }).click()
  await page.getByRole('link', { name: 'Assistant', exact: true }).click()
  await page.getByRole('button', { name: 'Where is my platform?' }).click()
  await expect(page.getByRole('log')).toContainText('platform 2')
  await page.goto('/unknown')
  await expect(page.getByRole('alert')).toBeVisible()
})

test('public station and FAQ documents persist locally without passenger records', async ({ page }) => {
  await page.goto('/station')
  await expect(page.getByRole('button', { name: 'Accessible lift' })).toBeVisible()
  const storedKeys = await page.evaluate(() => new Promise<IDBValidKey[]>((resolve, reject) => {
    const request = indexedDB.open('mahsr-public-documents')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const transaction = db.transaction('documents')
      const keys = transaction.objectStore('documents').getAllKeys()
      transaction.oncomplete = () => {
        db.close()
        resolve(keys.result)
      }
      transaction.onabort = () => reject(transaction.error)
    }
  }))
  expect(storedKeys).toEqual(['faq:en', 'station-guides'])
})
