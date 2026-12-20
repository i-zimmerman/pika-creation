import { expect, test, type Request } from '@playwright/test'
import type { Generation } from '../src/entities/generation'

// Repeated runs share the Playwright server's in-memory database.
test('submits once, resumes polling and shows newest results first', async ({ page, request }) => {
  const endpoint = '/api/generations'
  const history = await request.get(endpoint)
  expect(history.ok()).toBe(true)
  const { items }: { items: Generation[] } = await history.json()
  const previousIds = items.map((item) => item.id)

  const submissions: Request[] = []
  const isSubmission = (req: Request) => req.method() === 'POST' && req.url().endsWith(endpoint)
  const nextResponse = () => page.waitForResponse((response) => isSubmission(response.request()))
  page.on('request', (request) => {
    if (isSubmission(request)) submissions.push(request)
  })
  await page.goto('/apps/create-image')
  const prompt = page.getByRole('textbox', { name: 'Prompt' })
  const generate = page.getByRole('button', { name: /^Generat/ })
  const assets = page.getByRole('region', { name: 'Assets' })
  const rows = assets.getByRole('article')
  const latest = rows.first()
  const latestStatus = latest.getByRole('status')
  const description = 'A tiny astronaut exploring a bioluminescent forest.'
  const expectHistory = async (ids: number[]) => {
    await expect(rows).toHaveCount(ids.length)
    const labels = await rows.evaluateAll((nodes) =>
      nodes.map((row) => row.getAttribute('aria-labelledby')),
    )
    expect(labels).toEqual(ids.map((id) => `generation-${id}`))
  }

  await expectHistory(previousIds)
  await prompt.fill('   ')
  await expect(generate).toBeDisabled()
  await prompt.fill(description)
  await page.getByRole('button', { name: /^Style:/ }).click()
  await page.getByRole('option', { name: 'Cinematic' }).click()
  await page.getByRole('button', { name: /^Aspect ratio:/ }).click()
  await page.getByRole('option', { name: '16:9' }).click()

  const [accepted] = await Promise.all([nextResponse(), generate.dblclick()])
  expect(accepted.status()).toBe(202)
  const { id: successId }: Generation = await accepted.json()
  expect(previousIds).not.toContain(successId)
  const afterSuccess = [successId, ...previousIds]
  await expectHistory(afterSuccess)
  await expect(latestStatus).toHaveText('Queued')
  await expect(generate).toBeDisabled()
  await expect(latestStatus).toHaveText('Processing')
  await page.reload()
  await expectHistory(afterSuccess)
  await expect(latestStatus).toHaveText('Succeeded')
  expect(submissions).toHaveLength(1)
  expect(submissions[0]?.postDataJSON()).toEqual({
    prompt: description,
    aspectRatio: '16:9',
    style: 'Cinematic',
  })
  const result = latest.getByRole('img')
  await expect(result).toHaveAttribute('src', '/api/fixtures/result.png')
  await expect(result).toHaveJSProperty('naturalWidth', 1187)

  // Drop the acknowledgement after the real API has committed this action.
  let droppedId: number | undefined
  await page.route('**' + endpoint, async (route) => {
    if (route.request().method() === 'POST' && droppedId === undefined) {
      const response = await route.fetch()
      expect(response.status()).toBe(202)
      droppedId = (await response.json()).id
      await route.abort()
    } else {
      await route.continue()
    }
  })
  await prompt.fill('  FaIL  ')
  const [replay] = await Promise.all([nextResponse(), generate.click()])
  expect(replay.status()).toBe(200)
  const { id: failedId }: Generation = await replay.json()
  expect(failedId).toBe(droppedId)
  expect(afterSuccess).not.toContain(failedId)
  const finalIds = [failedId, ...afterSuccess]
  await expectHistory(finalIds)
  await expect(latestStatus).toHaveText('Failed')
  await page.reload()
  await expectHistory(finalIds)
  const keys = submissions.map((request) => request.headers()['idempotency-key'])
  expect(keys).toHaveLength(3)
  expect(keys[0]).toBeTruthy()
  expect(keys[1]).toBeTruthy()
  expect(keys[1]).not.toBe(keys[0])
  expect(keys[2]).toBe(keys[1])
  await expect(latestStatus).toHaveText('Failed')
  for (const input of ['FaIL', 'Photorealistic', '1:1']) {
    await expect(latest).toContainText(input)
  }
  const failedPreview = latest.getByRole('figure')
  const failureHeading = failedPreview.getByRole('heading', { level: 3 })
  await expect(failureHeading).toBeVisible()
  await expect(failureHeading).toHaveText('Failed to generate an image')
  await expect(failedPreview).toContainText('Try a different prompt.')
  await expect(latest).not.toContainText('The mock provider rejected this prompt.')
  await expect(failedPreview.locator('img, svg')).toHaveCount(0)
  await expect(rows.nth(1).getByRole('status')).toHaveText('Succeeded')
  for (const input of [description, 'Cinematic', '16:9']) {
    await expect(rows.nth(1)).toContainText(input)
  }
  const successfulPreview = rows.nth(1).getByRole('figure')
  await expect(successfulPreview.getByRole('img')).toBeVisible()
  const successfulBox = await successfulPreview.boundingBox()
  expect(await failedPreview.boundingBox()).toMatchObject({
    width: successfulBox?.width,
    height: successfulBox?.height,
  })
})

test('Tab fills the example and Enter generates it only once', async ({ page, request }) => {
  const endpoint = '/api/generations'
  const history = await request.get(endpoint)
  expect(history.ok()).toBe(true)
  const { items }: { items: Generation[] } = await history.json()
  let submissions = 0
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().endsWith(endpoint)) submissions++
  })

  await page.goto('/apps/create-image')
  const prompt = page.getByRole('textbox', { name: 'Prompt' })
  const generate = page.getByRole('button', { name: /^Generat/ })
  const rows = page.getByRole('region', { name: 'Assets' }).getByRole('article')
  const example = 'A tiny astronaut exploring a bioluminescent forest.'
  await prompt.press('Enter')
  await expect(prompt).toHaveValue('')
  await prompt.press('Shift+Enter')
  await expect(prompt).toHaveValue('\n')
  await prompt.fill('')
  await prompt.press('Tab')
  await expect(prompt).toBeFocused()
  await expect(prompt).toHaveValue(example)
  await expect(generate).toBeEnabled()

  await page.keyboard.press('Enter')
  await expect(rows).toHaveCount(items.length + 1)
  await expect(generate).toBeDisabled()
  await prompt.press('Enter')
  await expect(rows.first().getByRole('status')).toHaveText('Succeeded')
  await expect(rows.first().getByRole('heading')).toHaveText(example)
  await expect(rows).toHaveCount(items.length + 1)
  expect(submissions).toBe(1)
})
