
import { expect, test } from '@playwright/test'
import { login, register } from './helpers'

test('user registers, searches, books, sees the booking, cancels, and seats are restored', async ({ page }) => {
  const email = await register(page, 'Eve Tester')

  // Browse and search
  await page.getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Events' }).click()

  await page.getByLabel('Search events').fill('jazz')
  await expect(page.getByRole('article')).toHaveCount(1)

  await page.getByRole('link', {
    name: 'Midnight Jazz Sessions',
    exact: true,
  }).click()

  // Details show availability
  await expect(
    page.getByRole('heading', { name: 'Midnight Jazz Sessions' })
  ).toBeVisible()

  await expect(page.getByText('120 of 120 seats left')).toBeVisible()

  // Book 2 tickets
  await page.getByRole('button', { name: 'More tickets' }).click()
  await expect(page.getByTestId('total')).toContainText('50.00')

  await page.getByRole('button', { name: 'Book tickets' }).click()
  await expect(page.getByText(/booking confirmed/i)).toBeVisible()

  // Reloading keeps the session and updates available seats
  await page.reload()
  await expect(page.getByText('118 of 120 seats left')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Log in' })).toHaveCount(0)

  // Verify booking and cancel it
  await page.getByRole('link', { name: 'My bookings' }).click()

  const booking = page.getByRole('article', {
    name: /Booking for Midnight Jazz/,
  })

  await expect(booking).toContainText('confirmed')
  await expect(booking).toContainText('2 ×')

  await booking.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Yes, cancel booking' }).click()

  await expect(booking).toContainText('cancelled')
  await expect(booking.getByRole('button', { name: 'Cancel' })).toHaveCount(0)

  // Seats should be restored
  await page.getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Events' }).click()

  await page.getByLabel('Search events').fill('jazz')

  await page.getByRole('link', {
    name: 'Midnight Jazz Sessions',
    exact: true,
  }).click()

  await expect(page.getByText('120 of 120 seats left')).toBeVisible()

  // Log out and back in
  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Log in' })).toBeVisible()

  await login(page, email, 'password123')

  await expect(
    page.getByRole('heading', { name: /Hello, Eve Tester/ })
  ).toBeVisible()
})

test('edge cases: invalid quantity, sold-out event, wrong password, protected routes', async ({ page }) => {
  // Visitors should be sent to login
  await page.goto('/bookings')
  await expect(page).toHaveURL(/\/login/)

  // Wrong password should show an error
  await login(page, 'nobody@example.com', 'wrong-password')
  await expect(page.getByRole('alert'))
    .toContainText('Invalid email or password')

  // Register a new user
  await register(page, 'Edge Case')
  await page.goto('/events')

  await page.getByLabel('Search events').fill('indie')

  // Select the exact event title link
  await page.getByRole('link', {
    name: 'Indie Night Vol. 3',
    exact: true,
  }).click()

  // Asking for more tickets than available should fail
  await page.getByLabel('Number of tickets').fill('3')
  await page.getByRole('button', { name: 'Book tickets' }).click()

  await expect(page.getByRole('alert'))
    .toContainText('Choose between 1 and 2')

  // Buy the remaining 2 tickets
  await page.getByLabel('Number of tickets').fill('2')
  await page.getByRole('button', { name: 'Book tickets' }).click()

  await expect(page.getByText(/booking confirmed/i)).toBeVisible()

  // Event should now be sold out
  await page.reload()

  await expect(
    page.getByRole('button', { name: 'Sold out' })
  ).toBeDisabled()
})

test('regular users cannot reach the admin area', async ({ page }) => {
  await register(page, 'Plain User')

  await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0)

  await page.goto('/admin')
  await expect(page).toHaveURL(/\/dashboard/)
})
