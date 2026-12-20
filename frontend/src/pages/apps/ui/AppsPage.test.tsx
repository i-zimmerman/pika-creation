import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import { AppsPage } from './AppsPage'

test('the catalog contains one Create Image link under the Apps landmark', () => {
  const html = renderToStaticMarkup(
    <MemoryRouter initialEntries={['/apps']}>
      <AppsPage />
    </MemoryRouter>,
  )

  expect(html).toContain('<main aria-label="Apps"')
  expect(html.match(/<a /g)).toHaveLength(1)
  expect(html).toContain('href="/apps/create-image"')
  expect(html).toContain('aria-label="Create Image"')
})
