import { useState } from 'react'
import { AppCard, createImage } from '@/entities/app'
import { SearchField } from '@/shared/ui'

const searchText =
  `${createImage.title} ${createImage.model} ${createImage.description}`.toLowerCase()

/** Catalog limited to the single app in the take-home brief. */
export function AppsPage() {
  const [query, setQuery] = useState('')
  const matches = searchText.includes(query.trim().toLowerCase().replace(/\s+/g, ' '))

  return (
    <main
      aria-label="Apps"
      className="min-w-0 flex-1 bg-canvas px-[clamp(16px,5vw,96px)] py-16 compact:py-3"
    >
      <title>Apps · Pika Creation</title>
      <div className="mx-auto flex max-w-catalog flex-col gap-9 compact:gap-4">
        <h1 className="sr-only">Apps</h1>
        <SearchField
          label="Search apps"
          placeholder="Search for apps, models and more..."
          value={query}
          onChange={setQuery}
        />
        {matches ? (
          <AppCard {...createImage} />
        ) : (
          <p role="status" className="text-body tracking-copy text-description">
            No apps found
          </p>
        )}
      </div>
    </main>
  )
}
