import { randomUUID } from 'node:crypto'
import { expect, test, type APIRequestContext } from '@playwright/test'

const backend = process.env.VITE_SUPABASE_URL ?? ''
const publicKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''
const firstToken = process.env.MAHSR_BOOKING_TEST_FIRST_TOKEN ?? ''
const secondToken = process.env.MAHSR_BOOKING_TEST_SECOND_TOKEN ?? ''
test.skip(!backend || !publicKey || !firstToken || !secondToken, 'Requires a seeded test database and two test passenger sessions.')

type Receipt = { id: string; reference: string; total_paise: number; status: string }

function rpc(request: APIRequestContext, name: string, body: object, token = publicKey) {
  return request.post(`${backend}/rest/v1/rpc/${name}`, {
    headers: { apikey: publicKey, Authorization: `Bearer ${token}` }, data: body,
  })
}

test('concurrent overlapping bookings claim the seat only once and isolate booking history', async ({ request }) => {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const search = await rpc(request, 'search_runs', { from_code: 'BKC', to_code: 'ADI', travel_date: today, travel_class: 'standard', party_size: 1 })
  expect(search.ok()).toBeTruthy()
  const run = (await search.json() as { run_id: string; train_number: string }[]).find(train => train.train_number === 'HSR-201')
  if (!run) throw new Error('HSR-201 was not seeded for today.')
  const segment = { run_id: run.run_id, from_code: 'BKC', to_code: 'ADI', travel_class: 'standard' }
  const map = await rpc(request, 'get_seat_map', segment)
  expect(map.ok()).toBeTruthy()
  const available = (await map.json() as { fare_paise: number; seats: { id: string; available: boolean }[] })
  const [seat, extraSeat] = available.seats.filter(item => item.available)
  const payload = {
    ...segment, passengers: [{ seat_id: seat.id, name: 'Test Passenger' }], idempotency_key: randomUUID(),
  }
  const overlap = { ...payload, from_code: 'THN', to_code: 'SUR', idempotency_key: randomUUID() }
  const anonymous = await rpc(request, 'create_booking', payload)
  expect([401, 403]).toContain(anonymous.status())

  const competing = [
    { token: firstToken, request: payload },
    { token: secondToken, request: overlap },
  ]
  const responses = await Promise.all(competing.map(item => rpc(request, 'create_booking', item.request, item.token)))
  const winnerIndex = responses.findIndex(response => response.ok())
  const receipts = await Promise.all(responses.map(async (response, index) =>
    response.ok() ? { token: competing[index].token, booking: await response.json() as Receipt } : null))
  try {
    expect(responses.map(response => response.status()).sort()).toEqual([200, 409])
    const winner = competing[winnerIndex]
    const loser = competing[1 - winnerIndex]
    const booking = receipts[winnerIndex]!.booking
    expect(booking.reference).toMatch(/^MAHSR-[A-F0-9]{32}$/)
    expect(booking.status).toBe('confirmed')
    if (winnerIndex === 0) expect(booking.total_paise).toBe(available.fare_paise)
    const retry = await rpc(request, 'create_booking', winner.request, winner.token)
    expect(await retry.json()).toEqual(booking)
    const altered = await rpc(request, 'create_booking', {
      ...winner.request, passengers: [{ seat_id: seat.id, name: 'Different passenger' }],
    }, winner.token)
    expect(altered.status()).toBe(400)
    const conflict = await rpc(request, 'create_booking', {
      ...loser.request, idempotency_key: randomUUID(),
      passengers: [...loser.request.passengers, { seat_id: extraSeat.id, name: 'Second passenger' }],
    }, loser.token)
    expect(conflict.status()).toBe(409)
    const afterConflict = await rpc(request, 'get_seat_map', segment)
    const inventory = (await afterConflict.json() as typeof available).seats
    expect(inventory.find(item => item.id === extraSeat.id)?.available).toBe(true)
    const ownHistory = await rpc(request, 'booking_history', {}, winner.token)
    expect(await ownHistory.json()).toEqual(expect.arrayContaining([expect.objectContaining({ id: booking.id })]))
    const tickets = await rpc(request, 'booking_tickets', { requested_booking: booking.id }, winner.token)
    expect(tickets.ok()).toBe(true)
    const [ticket] = await tickets.json() as { token: string; passenger_name: string; reference: string }[]
    expect(ticket).toMatchObject({ passenger_name: 'Test Passenger', reference: booking.reference })
    expect(ticket.token).toMatch(/^[a-f0-9-]{36}$/)
    const otherTicket = await rpc(request, 'booking_tickets', { requested_booking: booking.id }, loser.token)
    expect(await otherTicket.json()).toEqual([])
    const verification = await rpc(request, 'verify_ticket', { token: ticket.token })
    expect(await verification.json()).toBe(true)
    const otherHistory = await rpc(request, 'booking_history', {}, loser.token)
    expect(await otherHistory.json()).not.toEqual(expect.arrayContaining([expect.objectContaining({ id: booking.id })]))
    expect((await rpc(request, 'cancel_booking', { booking_id: booking.id }, loser.token)).ok()).toBe(false)

    // A journey starting where the longer journey ends can use the same physical seat.
    const onward = await rpc(request, 'create_booking', {
      ...payload, from_code: 'ADI', to_code: 'SBI', idempotency_key: randomUUID(),
      passengers: [...payload.passengers, { seat_id: extraSeat.id, name: 'Onward Passenger' }],
    }, loser.token)
    expect(onward.ok()).toBe(true)
    const onwardReceipt = await onward.json() as Receipt
    receipts.push({ token: loser.token, booking: onwardReceipt })
    const onwardTickets = await rpc(request, 'booking_tickets', { requested_booking: onwardReceipt.id }, loser.token)
    const onwardTokens = (await onwardTickets.json() as { token: string }[]).map(item => item.token)
    expect(onwardTokens).toHaveLength(2)
    expect(new Set([ticket.token, ...onwardTokens]).size).toBe(3)
    expect((await rpc(request, 'cancel_booking', { booking_id: booking.id }, winner.token)).ok()).toBe(true)
    expect((await rpc(request, 'cancel_booking', { booking_id: booking.id }, winner.token)).ok()).toBe(true)
    const cancelledVerification = await rpc(request, 'verify_ticket', { token: ticket.token })
    expect(await cancelledVerification.json()).toBe(false)
    const restored = await rpc(request, 'get_seat_map', segment)
    expect((await restored.json() as typeof available).seats.find(item => item.id === seat.id)?.available).toBe(true)
  } finally {
    for (const receipt of receipts) {
      if (receipt) await rpc(request, 'cancel_booking', { booking_id: receipt.booking.id }, receipt.token)
    }
  }
})

test('a signed-in passenger completes checkout and sees their booking through the Data API', async ({ page }) => {
  const claims = JSON.parse(Buffer.from(firstToken.split('.')[1], 'base64url').toString()) as { sub: string }
  await page.route('**/auth/v1/token?grant_type=password', route => route.fulfill({ json: {
    access_token: firstToken, token_type: 'bearer', expires_in: 3600, refresh_token: 'test-session',
    user: { id: claims.sub, aud: 'authenticated', role: 'authenticated', email: 'booking-test@example.test' },
  } }))
  await page.goto('/plan')
  await page.getByRole('button', { name: 'Search trains' }).click()
  await page.getByRole('link', { name: 'Select train' }).first().click()
  await page.getByRole('button', { name: 'C1 1B, accessible', exact: true }).click()
  await page.getByRole('button', { name: 'Review booking' }).click()
  await expect(page).toHaveURL(/\/login\?next=/)
  await page.getByLabel('Email').fill('booking-test@example.test')
  await page.getByLabel('Password').fill('Synthetic-test-password-1')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByLabel(/Passenger 1 name/).fill('Browser Test Passenger')
  await page.getByRole('button', { name: 'Simulate payment and book' }).click()
  await expect(page.getByRole('heading', { name: 'Booking confirmed' })).toBeVisible()
  const reference = await page.getByText(/^MAHSR-[A-F0-9]{32}$/).innerText()
  await page.getByRole('link', { name: 'View digital ticket' }).click()
  await expect(page.getByText('Browser Test Passenger', { exact: true })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Ticket verification QR code' })).toBeVisible()
  await page.getByRole('link', { name: 'Verify ticket' }).click()
  await expect(page.getByRole('heading', { name: 'Ticket verified' })).toBeVisible()
  await page.goto('/dashboard')
  await expect(page.getByText(reference, { exact: true })).toBeVisible()
  const journey = page.locator('.card').filter({ hasText: reference })
  await journey.getByRole('link', { name: 'Boarding assistance' }).click()
  await page.getByRole('link', { name: 'Directions to coach' }).click()
  await page.getByRole('checkbox', { name: 'Step-free route' }).check()
  await expect(page.getByText(/Take the lift to Accessible lift landing/)).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Boarding assistance' })).toBeVisible()
  await page.goto('/dashboard')
  await page.route('https://tile.openstreetmap.org/**', route => route.abort())
  await journey.getByRole('link', { name: 'Track this train' }).click()
  await expect(page.getByRole('heading', { name: 'Simulated station times' })).toBeVisible()
  await page.goto('/dashboard')
  await page.getByRole('link', { name: 'Booking history' }).click()
  const record = page.locator('section').filter({ hasText: reference })
  await expect(record.getByText('Confirmed', { exact: true })).toBeVisible()
  await record.getByRole('button', { name: 'Cancel booking' }).click()
  await page.getByRole('button', { name: 'Confirm cancellation' }).click()
  await expect(record.getByText('Cancelled', { exact: true })).toBeVisible()
})

test('Python delivers owner-only alerts and saves read state', async ({ page, request }) => {
  test.skip(process.env.MAHSR_PHASE8_FIXTURE !== '1', 'Requires a past simulated run with alerts published for the first test passenger.')
  const claims = JSON.parse(Buffer.from(firstToken.split('.')[1], 'base64url').toString()) as { sub: string }
  await page.route('**/auth/v1/token?grant_type=password', route => route.fulfill({ json: {
    access_token: firstToken, token_type: 'bearer', expires_in: 3600, refresh_token: 'test-session',
    user: { id: claims.sub, aud: 'authenticated', role: 'authenticated', email: 'booking-test@example.test' },
  } }))
  await page.goto('/login')
  await page.getByLabel('Email').fill('booking-test@example.test')
  await page.getByLabel('Password').fill('Synthetic-test-password-1')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Journey notifications' })).toBeVisible()
  const notice = page.locator('li').filter({ hasText: 'Arrived at Surat.' })
  await expect(notice).toBeVisible()
  const unauthorized = await request.get('/api/notifications')
  expect(unauthorized.status()).toBe(401)
  const other = await request.get('/api/notifications', { headers: { Authorization: `Bearer ${secondToken}` } })
  expect(await other.json()).not.toEqual(expect.arrayContaining([expect.objectContaining({ message: 'Arrived at Surat.' })]))
  if (await notice.getByRole('button', { name: 'Mark read' }).isVisible()) {
    await notice.getByRole('button', { name: 'Mark read' }).click()
  }
  await expect(notice.getByRole('button', { name: 'Mark read' })).toHaveCount(0)
  await page.reload()
  await expect(notice).toBeVisible()
  await expect(notice.getByRole('button', { name: 'Mark read' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Passenger profile' }).click()
  await page.getByLabel('Display name').fill('Python Test Passenger')
  await page.getByRole('button', { name: 'Save profile' }).click()
  await expect(page.getByText('Profile updated.', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Display name')).toHaveValue('Python Test Passenger')
  await page.getByRole('link', { name: 'Travel assistant' }).click()
  await page.getByRole('button', { name: 'Where is my platform?' }).click()
  await expect(page.getByRole('log')).toContainText('Your booking shows platform')
  await page.getByRole('checkbox', { name: /Let Gemini answer other questions/ }).check()
  await page.getByLabel('Message').fill('What luggage can I take?')
  const optional = page.waitForResponse(response => response.url().endsWith('/api/assistant'))
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  expect(await (await optional).json()).toEqual({ answer: null })
  await expect(page.getByRole('log')).toContainText('Try one of the suggested railway questions.')

})
