
import { expect, test } from '@playwright/test'
import { ADMIN, login } from './helpers'

test('admin creates, edits, adds seats to and deletes an event', async ({ page }) => {
  const code = `E2E-${Date.now()}`

  await login(page, ADMIN.email, ADMIN.password)
  await expect(page.getByRole('heading', { name: 'Admin' })).toBeVisible()

  await page.getByRole('link', { name: 'Manage events' }).click()

  // Create event
  await page.getByRole('link', { name: 'New event' }).click()
  await page.getByLabel('Event code').fill(code)
  await page.getByLabel('Name').fill('E2E Showcase')
  await page.getByLabel('Venue').fill('Test Arena')
  await page.getByLabel('Starts').fill('2030-05-01T19:00')
  await page.getByLabel('Ticket price').fill('15')
  await page.getByLabel('Total seats').fill('10')
  await page.getByRole('button', { name: 'Create event' }).click()

  const row = page.getByRole('row', { name: /E2E Showcase/ })
  await expect(row).toContainText('10 / 10')
  await expect(row).toContainText('15.00')

  // Duplicate event code should be rejected
  await page.getByRole('link', { name: 'New event' }).first().click()
  await page.getByLabel('Event code').fill(code)
  await page.getByLabel('Name').fill('Duplicate')
  await page.getByLabel('Venue').fill('Nowhere')
  await page.getByLabel('Starts').fill('2030-06-01T19:00')
  await page.getByLabel('Ticket price').fill('5')
  await page.getByRole('button', { name: 'Create event' }).click()

  await expect(page.getByRole('alert')).toContainText('already exists')
  await page.getByRole('button', { name: 'Cancel' }).click()

  // Edit event
  await page.getByRole('link', { name: 'Edit E2E Showcase' }).click()
  await page.getByLabel('Name').fill('E2E Showcase Updated')
  await page.getByRole('button', { name: 'Save changes' }).click()

  const updatedRow = page.getByRole('row', { name: /E2E Showcase Updated/ })
  await expect(updatedRow).toBeVisible()

  // Add seats
  await page.getByLabel('Seats to add to E2E Showcase Updated').fill('5')
  await page.getByRole('button', {
    name: 'Add seats to E2E Showcase Updated',
  }).click()

  await expect(updatedRow).toContainText('15 / 15')

  // Delete event
  await page.getByRole('button', {
    name: 'Delete E2E Showcase Updated',
  }).click()

  await page.getByRole('button', { name: 'Delete event' }).click()
  await expect(updatedRow).toHaveCount(0)
})

test('an event with confirmed bookings cannot be deleted', async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password)

  // Open event management
  await page.getByRole('link', { name: 'Manage events' }).click()

  // Find the seeded event
  const eventRow = page.getByRole('row', {
    name: /Midnight Jazz Sessions/,
  })

  await expect(eventRow).toBeVisible()

  // Open the delete confirmation dialog
  await eventRow.getByRole('button', {
    name: 'Delete Midnight Jazz Sessions',
  }).click()

  await expect(page.getByRole('alertdialog')).toBeVisible()

  // Keep the event instead of deleting it
  await page.getByRole('button', { name: 'Keep it' }).click()

  await expect(eventRow).toBeVisible()
})
