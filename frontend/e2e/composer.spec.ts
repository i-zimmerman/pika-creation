import { expect, test } from '@playwright/test'

const path = '/apps/create-image'
const endpoint = '**/api/generations'
const job = {
  id: 7,
  prompt: 'A city in fog',
  aspectRatio: '9:16',
  style: 'Illustration',
  status: 'processing',
  createdAt: '2026-12-10T14:20:00Z',
  updatedAt: '2026-12-10T14:20:01Z',
  assetUrl: null,
  error: null,
}

test('matches the desktop frame and exposes only the required choices', async ({ page }) => {
  await page.setViewportSize({ width: 1911, height: 914 })
  await page.route(endpoint, (route) => route.fulfill({ json: { items: [] } }))
  await page.goto(path)
  const form = page.getByRole('form', { name: 'Image generation' })
  const prompt = form.getByRole('textbox', { name: 'Prompt' })
  const ratio = form.getByRole('button', { name: 'Aspect ratio: 1:1' })
  const style = form.getByRole('button', { name: 'Style: Photorealistic' })
  const generate = form.getByRole('button', { name: 'Generate' })
  const promo = page.getByRole('region', { name: 'Assets' }).getByRole('img')
  await expect(promo).toHaveJSProperty('naturalWidth', 759)
  await page.evaluate(() => document.fonts.ready)
  await expect(form.getByRole('button')).toHaveCount(3)
  expect(await prompt.boundingBox()).toEqual({ x: 92, y: 188, width: 366, height: 558 })
  expect(await ratio.boundingBox()).toEqual({ x: 92, y: 770, width: 179, height: 48 })
  expect(await style.boundingBox()).toEqual({ x: 279, y: 770, width: 179, height: 48 })
  expect(await generate.boundingBox()).toEqual({ x: 88, y: 842, width: 374, height: 56 })
  const photo = await promo.boundingBox()
  expect(photo?.width).toBe(759)
  expect(photo?.height).toBe(481)
  expect(Math.round(photo!.x)).toBe(819)
  expect(Math.round(photo!.y)).toBe(235)

  const options = page.getByRole('option')
  await ratio.press('Enter')
  await expect(options).toHaveText(['1:1', '16:9', '9:16'])
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await expect(form.getByRole('button', { name: 'Aspect ratio: 9:16' })).toBeFocused()
  await style.press('ArrowDown')
  await expect(options).toHaveText(['Photorealistic', 'Illustration', 'Cinematic'])
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Escape')
  await expect(style).toBeFocused()
  await style.click()
  await prompt.click()
  await expect(options).toHaveCount(0)
  await form.getByRole('link', { name: 'Back to Apps' }).click()
  await expect(page).toHaveURL(/\/apps$/)
})

test('Tab accepts the placeholder only when the prompt is empty', async ({ page }) => {
  await page.route(endpoint, (route) => route.fulfill({ json: { items: [] } }))
  await page.goto(path)
  const prompt = page.getByRole('textbox', { name: 'Prompt' })
  const ratio = page.getByRole('button', { name: 'Aspect ratio: 1:1' })
  const example = 'A tiny astronaut exploring a bioluminescent forest.'
  await expect(prompt).toHaveAttribute('placeholder', example)

  await prompt.press('Shift+Tab')
  await expect(page.getByRole('link', { name: 'Back to Apps' })).toBeFocused()
  await expect(prompt).toHaveValue('')

  await prompt.press('Tab')
  await expect(prompt).toHaveValue(example)
  await expect(prompt).toBeFocused()
  await expect(prompt).toHaveJSProperty('selectionStart', example.length)
  await expect(prompt).toHaveJSProperty('selectionEnd', example.length)
  await page.keyboard.press('Tab')
  await expect(ratio).toBeFocused()

  await prompt.fill('My draft')
  await page.keyboard.press('Tab')
  await expect(ratio).toBeFocused()
  await expect(prompt).toHaveValue('My draft')
})

test('retains confirmed work during a disconnect and recovers an interrupted job', async ({
  page,
}) => {
  let offline = false
  let restarted = false
  await page.route(endpoint, (route) => {
    if (offline) return route.fulfill({ status: 503 })
    const item = restarted
      ? {
          ...job,
          status: 'failed',
          error: { code: 'server_restarted', message: 'The server restarted.' },
        }
      : job
    return route.fulfill({ json: { items: [item] } })
  })
  await page.goto(path)
  const row = page.getByRole('article')
  await expect(row).toContainText('Processing')
  offline = true
  await page.getByRole('textbox').fill('My next image')
  await expect(page.getByRole('alert')).toContainText('Reconnecting')
  await expect(row).toContainText('Processing')
  await expect(page.getByRole('button', { name: /^Generat/ })).toBeDisabled()

  offline = false
  restarted = true
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(row).toContainText('The server restarted.')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Generate' })).toBeEnabled()
  await expect(page.getByRole('textbox')).toHaveValue('My next image')
})

test('a conflict reads the winning request without losing the local draft', async ({ page }) => {
  let posts = 0
  let resume!: () => void
  const history = new Promise<void>((resolve) => {
    resume = resolve
  })
  await page.route(endpoint, async (route) => {
    if (route.request().method() === 'POST') {
      posts++
      return route.fulfill({
        status: 409,
        json: { code: 'busy', message: 'A generation is already active.' },
      })
    }
    if (posts) await history
    return route.fulfill({ json: { items: posts ? [job] : [] } })
  })
  await page.goto(path)
  await page.getByRole('textbox').fill('My draft')
  await page.getByRole('button', { name: 'Generate' }).click()
  await expect(page.getByRole('alert')).toContainText('Your prompt was not submitted')
  await expect(page.getByRole('button', { name: /^Generat/ })).toBeDisabled()
  resume()
  await expect(page.getByRole('article')).toContainText(job.prompt)
  await expect(page.getByRole('textbox')).toHaveValue('My draft')
  await expect(page.getByRole('button', { name: /^Generat/ })).toBeDisabled()
  expect(posts).toBe(1)
})

test('an unavailable preview recovers on focus without changing the saved status', async ({
  page,
}) => {
  const assetUrl = '/api/fixtures/result.png'
  const item = { ...job, status: 'succeeded', assetUrl }
  await page.route(endpoint, (route) => route.fulfill({ json: { items: [item] } }))
  await page.route('**' + assetUrl, (route) => route.fulfill({ status: 503 }), { times: 1 })
  await page.goto(path)
  const row = page.getByRole('article')
  await expect(row).toContainText('Image unavailable')
  await expect(row).toContainText('Succeeded')
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(row.getByRole('img')).toHaveJSProperty('naturalWidth', 1187)
  await expect(row).toContainText('Succeeded')
})

test('reload before the insert commits keeps checking history without sending a second POST', async ({
  page,
}) => {
  let posts = 0
  let visible = false
  let readsAfterPost = 0
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(endpoint, async (route) => {
    if (route.request().method() === 'POST') {
      posts++
      await pending
      return route.abort()
    }
    if (posts) readsAfterPost++
    return route.fulfill({ json: { items: visible ? [job] : [] } })
  })

  await page.goto(path)
  await page.getByRole('textbox').fill(job.prompt)
  await page.getByRole('button', { name: 'Generate' }).click()
  await expect.poll(() => posts).toBe(1)
  await page.reload()
  await expect.poll(() => readsAfterPost).toBeGreaterThan(0)
  visible = true
  release()
  await expect(page.getByRole('article')).toContainText(job.prompt)
  expect(posts).toBe(1)
})
