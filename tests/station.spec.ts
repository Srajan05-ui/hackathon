import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { findWalkingRoute, type StationPath } from '../src/data/station-routing'

const layout = JSON.parse(readFileSync(new URL('../src/data/station-guides.json', import.meta.url), 'utf8')) as { paths: StationPath[] }

test('Dijkstra chooses the shortest walk and a longer lift route when step-free is selected', () => {
  const shortest = findWalkingRoute(layout.paths, 'entrance', 'p2-center')
  const stepFree = findWalkingRoute(layout.paths, 'entrance', 'p2-center', true)
  expect(shortest?.metres).toBe(219)
  expect(shortest?.steps.map(step => step.kind)).toContain('stairs')
  expect(stepFree?.metres).toBe(264)
  expect(stepFree?.steps.map(step => step.kind)).toContain('lift')
  expect(stepFree?.steps.every(step => step.kind !== 'stairs' && step.kind !== 'escalator')).toBe(true)
  expect(findWalkingRoute(layout.paths, 'help', 'help')).toEqual({ metres: 0, minutes: 0, steps: [] })
  expect(findWalkingRoute(layout.paths, 'unknown', 'help')).toBeNull()
  expect(findWalkingRoute([{ start: 'a', end: 'b', kind: 'stairs', metres: 10 }], 'a', 'b', true)).toBeNull()
})

test('an on-screen facility changes the route and step-free highlights the lift', async ({ page }) => {
  await page.goto('/station')
  await page.getByRole('button', { name: 'Route to Platform 2 · middle coaches', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Destination' })).toHaveValue('p2-center')
  await expect(page.getByText('219 m · About 3 min')).toBeVisible()
  await expect(page.getByText(/Take the stairs to Stairs landing/)).toBeVisible()
  await page.getByRole('checkbox', { name: 'Step-free route' }).check()
  await expect(page.getByText('264 m · About 5 min')).toBeVisible()
  await expect(page.getByText(/Take the lift to Accessible lift landing/)).toBeVisible()
  await expect(page.getByText(/Take the stairs to/)).toHaveCount(0)
})

test('a sample booking supplies boarding guidance and keeps the confirmation after reload', async ({ page }) => {
  await page.goto('/trains')
  await page.getByRole('link', { name: 'Choose seats' }).first().click()
  await page.getByRole('button', { name: 'C1 1B, accessible', exact: true }).click()
  await page.getByRole('button', { name: 'Review booking' }).click()
  await page.getByLabel(/Passenger 1 name/).fill('Demo Rider')
  await page.getByRole('button', { name: 'Simulate payment and book' }).click()
  await expect(page.getByRole('heading', { name: 'Booking confirmed' })).toBeVisible()
  await page.goto('/dashboard')
  await page.getByRole('link', { name: 'Boarding assistance' }).click()
  await expect(page.getByText('Platform 1 · Gate A')).toBeVisible()
  await expect(page.getByText('Coach C1 · front section · Seat 1B')).toBeVisible()
  await page.getByRole('link', { name: 'Directions to coach' }).click()
  await expect(page.getByRole('combobox', { name: 'Destination' })).toHaveValue('p1-front')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Demo boarding confirmation' }).click()
  await page.getByRole('button', { name: 'Confirm boarding', exact: true }).click()
  await expect(page.getByRole('status', { name: '' })).toContainText('Boarded')
  await page.reload()
  await expect(page.getByRole('status', { name: '' })).toContainText('Boarded')
  await page.getByRole('link', { name: 'Digital ticket', exact: true }).click()
  await expect(page.getByRole('img', { name: 'Ticket verification QR code' })).toBeVisible()
})
