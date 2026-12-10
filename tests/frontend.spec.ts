import { expect, test } from '@playwright/test'

const screens = [
  ['/', 'Book your high-speed train'],
  ['/login', 'Sign in'],
  ['/register', 'Create an account'],
  ['/dashboard', 'My journey'],
  ['/plan', 'Plan a journey'],
  ['/trains', 'Train results'],
  ['/seats/101', 'Choose your seats'],
  ['/booking', 'Review booking'],
  ['/ticket', 'Digital ticket'],
  ['/map', 'Corridor map'],
  ['/verify-ticket', 'Ticket verification'],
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
      const back = page.getByRole('button', { name: 'Back', exact: true })
      if (path === '/') await expect(back).toHaveCount(0)
      else await expect(back).toBeVisible()
      const pageWidth = await page.locator('html').evaluate(node => node.scrollWidth)
      expect(pageWidth, path).toBeLessThanOrEqual(width)
    }
    expect(errors).toEqual([])
  })
}

test('guest can validate, book a simulated seat, see history and cancel', async ({ page }) => {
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
  const seatMapUrl = page.url()
  await page.getByRole('button', { name: 'Review booking' }).click()
  await expect(page.getByText('Seats: C1 1B')).toBeVisible()
  await page.getByLabel(/Passenger 1 name/).fill('Demo Rider')
  await page.getByRole('button', { name: 'Simulate payment and book' }).click()
  await expect(page.getByRole('heading', { name: 'Booking confirmed' })).toBeVisible()
  await expect(page.getByText(/^DEMO-[A-F0-9]{32}$/)).toBeVisible()
  expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain('Demo Rider')
  await page.getByRole('link', { name: 'View booking history' }).click()
  await expect(page.getByText('Confirmed', { exact: true })).toBeVisible()
  await page.goto(seatMapUrl)
  await expect(page.getByRole('button', { name: 'C1 1B, accessible, booked' })).toBeDisabled()
  await page.goto('/bookings')
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: 'Confirm cancellation' }).click()
  await expect(page.getByText('Cancelled', { exact: true })).toBeVisible()
  await page.goto(seatMapUrl)
  await expect(page.getByRole('button', { name: 'C1 1B, accessible', exact: true })).toBeEnabled()
})

test('mobile navigation connects dashboard and station facilities', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('link', { name: 'My journey' }).click()
  await expect(page.getByRole('button', { name: 'Open navigation' })).toHaveAttribute('aria-expanded', 'false')
  await page.getByRole('link', { name: 'Explore station' }).click()
  await page.getByRole('button', { name: 'Accessible lift', exact: true }).click()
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
  await expect(page.getByRole('button', { name: 'Accessible lift', exact: true })).toBeVisible()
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

test('sample booking issues a downloadable QR, and cancelled tickets fail verification', async ({ page }) => {
  await page.goto('/trains')
  await page.getByRole('link', { name: 'Choose seats' }).first().click()
  await page.getByRole('button', { name: 'C1 1B, accessible', exact: true }).click()
  await page.getByRole('button', { name: 'Review booking' }).click()
  await page.getByLabel(/Passenger 1 name/).fill('Sample Only')
  await page.getByRole('button', { name: 'Simulate payment and book' }).click()
  await page.getByRole('link', { name: 'View digital ticket' }).click()
  await expect(page.getByRole('img', { name: 'Ticket verification QR code' })).toBeVisible()
  await expect(page.getByText('Demo passenger 1', { exact: true })).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download ticket' }).click()
  expect((await download).suggestedFilename()).toMatch(/^mahsr-ticket-DEMO-.*\.html$/)
  await page.getByRole('link', { name: 'Verify ticket' }).click()
  await expect(page.getByRole('heading', { name: 'Ticket verified' })).toBeVisible()
  const verificationUrl = page.url()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Digital ticket', exact: true })).toBeVisible()
  await page.goto('/dashboard')
  await expect(page.getByRole('link', { name: 'View digital ticket' })).toBeVisible()
  await page.getByRole('link', { name: 'Booking history' }).click()
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await page.getByRole('button', { name: 'Confirm cancellation' }).click()
  await page.goto(verificationUrl)
  await expect(page.getByRole('heading', { name: 'Ticket not valid' })).toBeVisible()
})

test('corridor map selects stations and Back returns to the station guide', async ({ page }) => {
  await page.goto('/station')
  await page.getByRole('link', { name: 'Open corridor map' }).click()
  await page.getByRole('button', { name: 'Surat', exact: true }).click()
  await expect(page.getByText('Surat · Gujarat · Stop 7 of 12')).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Station guide', exact: true })).toBeVisible()
})
