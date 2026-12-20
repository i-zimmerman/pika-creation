import { expect, test } from '@playwright/test'

test('renders the Apps canvas with the Tailwind theme', async ({ page }) => {
  await page.goto('/')
  const main = page.getByRole('main', { name: 'Apps' })
  await expect(main).toBeVisible()
  await expect(main).toHaveCSS('background-color', 'rgb(250, 248, 244)')
})

test('proxies the database health check to NestJS', async ({ request }) => {
  const response = await request.get('/api/health')
  expect(response.ok()).toBe(true)
  expect(await response.json()).toEqual({ status: 'ok', database: 'sqlite' })
})
