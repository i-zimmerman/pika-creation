import { expect, test } from '@playwright/test'

test.use({ isMobile: true, hasTouch: true })

test('the prompt fills the available width when history stacks below the composer', async ({ page }) => {
  await page.setViewportSize({ width: 734, height: 970 })
  await page.route('**/api/generations', (route) => route.fulfill({ json: { items: [] } }))
  await page.goto('/apps/create-image')
  const prompt = page.getByRole('textbox', { name: 'Prompt' })
  expect(await prompt.boundingBox()).toMatchObject({ x: 92, width: 619 })

  await page.setViewportSize({ width: 768, height: 970 })
  expect(await prompt.boundingBox()).toMatchObject({ x: 92, width: 366 })
})

test('reveals a new generation without moving the page on entry or polling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const job = {
    id: 2,
    prompt: 'A lighthouse',
    aspectRatio: '1:1',
    style: 'Photorealistic',
    status: 'queued',
    createdAt: '2026-12-10T14:20:00Z',
    updatedAt: '2026-12-10T14:20:00Z',
    assetUrl: null,
    error: null,
  }
  const previous = {
    ...job,
    id: 1,
    prompt: 'fail',
    status: 'failed',
    error: { code: 'mock_failed', message: 'The mock provider rejected this prompt.' },
  }
  let submitted = false
  await page.route('**/api/generations', (route) => {
    if (route.request().method() === 'POST') {
      submitted = true
      return route.fulfill({ status: 202, json: job })
    }
    return route.fulfill({ json: { items: submitted ? [job, previous] : [previous] } })
  })
  await page.goto('/apps/create-image')
  const assets = page.getByRole('region', { name: 'Assets' })
  const status = assets.getByRole('article').first().getByRole('status')
  await expect(status).toHaveText('Failed')
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await expect(assets).toHaveCSS('overscroll-behavior-y', 'auto')

  await page.getByRole('textbox', { name: 'Prompt' }).fill(job.prompt)
  await page.getByRole('button', { name: 'Generate' }).tap()
  await expect(status).toHaveText('Queued')
  await expect(status).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)

  await page.evaluate(() => window.scrollTo(0, 0))
  job.status = 'processing'
  await expect(status).toHaveText('Processing')
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test('keeps Generate in view with reduced height and in landscape', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/generations', (route) => route.fulfill({ json: { items: [] } }))
  await page.goto('/apps/create-image')
  await page.getByRole('textbox', { name: 'Prompt' }).fill('A lighthouse')
  const generate = page.getByRole('button', { name: 'Generate' })
  await expect(generate).toBeEnabled()
  await page.setViewportSize({ width: 390, height: 500 })
  await expect(generate).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(generate).toBeInViewport({ ratio: 1 })
})
