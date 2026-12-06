import { randomUUID } from 'node:crypto'
import { expect, test, type APIRequestContext } from '@playwright/test'

test.skip(process.env.MAHSR_AUTH_E2E !== '1', 'Requires the local Supabase and Mailpit stack.')

const mailpit = 'http://127.0.0.1:54324'

async function emailLink(request: APIRequestContext, address: string, subject: string) {
  let messageId = ''
  await expect.poll(async () => {
    const response = await request.get(`${mailpit}/api/v1/messages`)
    const { messages } = await response.json() as {
      messages: { ID: string; Subject: string; To: { Address: string }[] }[]
    }
    messageId = messages.find(message =>
      message.Subject.toLowerCase().includes(subject) && message.To.some(recipient => recipient.Address === address),
    )?.ID ?? ''
    return messageId
  }, { timeout: 15000 }).not.toBe('')
  const response = await request.get(`${mailpit}/api/v1/message/${messageId}`)
  const message = await response.json() as { HTML: string }
  const link = message.HTML.match(/href="([^"]*\/auth\/v1\/verify[^"]*)"/)?.[1]
  if (!link) throw new Error('No Supabase Auth verification link in the message.')
  return link.replaceAll('&amp;', '&')
}

test('passenger can confirm an account, update a profile, and recover access', async ({ page, request }) => {
  const email = `phase3-${randomUUID()}@example.test`
  const password = 'Synthetic-passenger-3!'
  const newPassword = 'Synthetic-passenger-4!'
  test.setTimeout(90000)
  await page.goto('/profile')
  await expect(page).toHaveURL(/\/login\?next=%2Fprofile/)
  await page.getByRole('link', { name: /Create an account/ }).click()
  await page.getByLabel('Full name').fill('Phase Three Rider')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Create an account' }).click()
  await expect(page.getByRole('status')).toContainText('Check your email')
  await page.goto(await emailLink(request, email, 'confirm'))
  await expect(page).toHaveURL(/\/dashboard$/)
  await page.getByRole('link', { name: 'Passenger profile' }).click()
  await expect(page.getByLabel('Display name')).toHaveValue('Phase Three Rider')
  await page.getByLabel('Display name').fill('Updated Demo Rider')
  await page.getByRole('combobox', { name: 'Preferred language' }).selectOption('mr')
  await page.getByRole('button', { name: 'Save profile' }).click()
  await expect(page.getByRole('status')).toContainText('Profile updated.')
  await page.reload()
  await expect(page.getByLabel('Display name')).toHaveValue('Updated Demo Rider')
  await expect(page.getByRole('combobox', { name: 'Preferred language' })).toHaveValue('mr')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login\?next=%2Fprofile$/)
  await page.getByRole('link', { name: 'Forgot password?' }).click()
  await expect(page).toHaveURL(/\/recover$/)
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await expect(page.getByRole('status')).toContainText('you will receive a reset link')
  await page.goto(await emailLink(request, email, 'reset'))
  await page.getByLabel('New password').fill(newPassword)
  await page.getByRole('button', { name: 'Set a new password' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await page.goto('/profile')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(newPassword)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/profile$/)
  await expect(page.getByLabel('Display name')).toHaveValue('Updated Demo Rider')
})
