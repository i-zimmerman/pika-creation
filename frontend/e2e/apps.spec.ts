import { expect, test } from '@playwright/test'

test('keeps the first tile and search at their Figma desktop positions', async ({ page }) => {
  await page.setViewportSize({ width: 1911, height: 1072 })
  await page.goto('/apps')
  await page.evaluate(() => document.fonts.ready)
  const main = page.getByRole('main', { name: 'Apps' })
  const card = main.getByRole('link', { name: 'Create Image' })
  await expect(main.getByRole('link')).toHaveCount(1)
  await expect(card).toBeVisible()
  await expect(page.getByRole('complementary')).toHaveCSS('width', '73px')
  expect(await main.getByRole('search').boundingBox()).toEqual({
    x: 210.5,
    y: 64,
    width: 1566,
    height: 54,
  })
  expect(await card.boundingBox()).toEqual({ x: 210.5, y: 154, width: 379, height: 386 })
  const cover = card.locator('img')
  await expect(cover).toHaveJSProperty('naturalWidth', 379)
  await expect(cover).toHaveCSS('height', '284px')
})

test('filters locally, clears by button or Escape, and opens the card by keyboard', async ({
  page,
}) => {
  await page.goto('/')
  const search = page.getByRole('searchbox', { name: 'Search apps' })
  const card = page.getByRole('link', { name: 'Create Image' })
  await search.fill('  CREATE   image  ')
  await expect(card).toBeVisible()
  await search.fill('Nano Banana')
  await expect(card).toBeVisible()
  await search.fill('not in the catalog')
  await expect(card).toHaveCount(0)
  await expect(page.getByRole('status')).toHaveText('No apps found')
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(search).toBeFocused()
  await expect(search).toHaveValue('')
  await search.fill('x')
  await search.press('Escape')
  await expect(search).toHaveValue('')
  await search.press('Tab')
  await expect(card).toBeFocused()
  await card.press('Enter')
  await expect(page).toHaveURL(/\/apps\/create-image$/)
  await expect(page.getByRole('main', { name: 'Create Image' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Prompt' })).toBeVisible()
  await page.goBack()
  await expect(card).toBeVisible()
})

test('sidebar changes the active link and keeps secondary sections empty', async ({ page }) => {
  await page.goto('/apps')
  const nav = page.getByRole('navigation')
  for (const label of ['Projects', 'Library', 'Jobs', 'Discover']) {
    const link = nav.getByRole('link', { name: label })
    await link.hover()
    await expect(link.getByText(label)).toHaveCSS('opacity', '1')
    await link.click()
    await expect(page).toHaveURL(new RegExp('/' + label.toLowerCase() + '$'))
    await expect(link).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('main', { name: label })).toBeEmpty()
  }
  await nav.getByRole('link', { name: 'Create' }).click()
  await expect(page.getByRole('main', { name: 'Apps' })).toBeVisible()
  await page.getByRole('link', { name: 'Create Image' }).click()
  await page.reload()
  await expect(page).toHaveURL(/\/apps\/create-image$/)
  await page.getByRole('link', { name: 'Pika Apps' }).click()
  await expect(page.getByRole('searchbox')).toBeVisible()
})
