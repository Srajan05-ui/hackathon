import { expect, test } from '@playwright/test'

test.skip(process.env.MAHSR_TRACKING_E2E !== '1', 'Requires the running Python tracking service.')

test('the map renders the simulated route and refreshes from the Python service', async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', route => route.abort())
  const initial = page.waitForResponse(response => response.url().includes('/api/tracking?run=sample') && response.ok())
  await page.goto('/track')
  const first = await (await initial).json()
  await expect(page.locator('.leaflet-container')).toBeVisible()
  await expect(page.locator('.leaflet-overlay-pane path').first()).toBeVisible()
  await expect(page.getByText(/OpenStreetMap/)).toBeVisible()
  await expect(page.getByText(/Simulated speed/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Simulated station times' })).toBeVisible()
  expect(first.stops).toHaveLength(12)
  const next = await page.waitForResponse(response => response.url().includes('/api/tracking?run=sample') && response.ok())
  expect((await next.json()).updated_at).not.toBe(first.updated_at)
})
