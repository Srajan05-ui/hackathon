import { expect, test } from '@playwright/test'

test.skip(process.env.MAHSR_SEARCH_E2E !== '1', 'Requires the seeded PostgreSQL Data API and the mobile OTP feature flag.')

test('planner queries seeded search in both directions and handles invalid searches', async ({ page }) => {
  await page.goto('/plan')
  const from = page.getByRole('combobox', { name: 'From', exact: true })
  const to = page.getByRole('combobox', { name: 'To', exact: true })
  await expect(from.locator('option')).toHaveCount(12)
  await from.selectOption('ADI')
  await to.selectOption('BKC')
  await page.getByRole('combobox', { name: 'Travel class' }).selectOption('Business')
  await page.getByRole('button', { name: 'Search trains' }).click()
  await expect(page.getByText('HSR-202', { exact: true })).toBeVisible()
  await expect(page.getByText('Business · 20 sample seats').first()).toBeVisible()
  await page.getByRole('combobox', { name: 'Departure' }).selectOption('later')
  await expect(page.getByText('HSR-202', { exact: true })).toHaveCount(0)
  await expect(page.getByText('HSR-204', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Select train' }).click()
  await expect(page.getByText('HSR-204 · Western Express · Business')).toBeVisible()
  await expect(page.getByRole('button', { name: 'C3 1A, window' })).toBeEnabled()
  await page.goto('/trains?from=BKC&to=ADI&party=9')
  await expect(page.getByRole('alert')).toContainText('Choose between one and six passengers.')
})

test('mobile OTP distinguishes sign-in from registration and clears a rejected code', async ({ page }) => {
  const otpRequests: { create_user: boolean; phone: string }[] = []
  await page.route('**/auth/v1/otp', async route => {
    otpRequests.push(route.request().postDataJSON())
    await route.fulfill({ json: {} })
  })
  await page.route('**/auth/v1/verify', async route => {
    expect(route.request().postDataJSON()).toMatchObject({ phone: '+919000000000', token: '654321', type: 'sms' })
    await route.fulfill({ status: 400, json: { code: 'otp_expired', message: 'Invalid code' } })
  })

  await page.goto('/login')
  await page.getByRole('button', { name: 'Mobile OTP' }).click()
  await page.getByLabel('Mobile number').fill('+91 9000000000')
  await page.getByRole('button', { name: 'Send code' }).click()
  const otp = page.getByLabel('SMS verification code')
  await expect(otp).toHaveAttribute('type', 'password')
  await otp.fill('654321')
  await page.getByRole('button', { name: 'Verify code' }).click()
  await expect(page.getByRole('alert')).toContainText('The code could not be verified.')
  await expect(otp).toHaveValue('')
  await expect(page.getByText('654321')).toHaveCount(0)
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain('654321')

  await page.goto('/register')
  await page.getByRole('button', { name: 'Mobile OTP' }).click()
  await page.getByLabel('Mobile number').fill('+919000000000')
  await page.getByRole('button', { name: 'Send code' }).click()
  await expect(page.getByLabel('SMS verification code')).toBeVisible()
  expect(otpRequests.map(request => request.create_user)).toEqual([false, true])
  expect(otpRequests.map(request => request.phone)).toEqual(['+919000000000', '+919000000000'])
})
