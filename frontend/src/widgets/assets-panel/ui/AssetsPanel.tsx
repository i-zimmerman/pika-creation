import { useLayoutEffect, useRef } from 'react'
import { createImage } from '@/entities/app'
import type { Generation } from '@/entities/generation'
import promo from '@/shared/assets/promo.png'
import { Asset } from './Asset'

type AssetsPanelProps = {
  items: Generation[] | null
  submittedId: number | null
  disconnected: boolean
}

function Introduction() {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-8 pr-6 pl-7 text-center text-white compact:gap-4 compact:py-4">
      <h2 className="-translate-y-1 type-display compact:text-2xl">{createImage.title}</h2>
      <img
        src={promo}
        width="759"
        height="481"
        alt="Two hands frame a moth on a green leaf"
        className="h-auto max-h-[55dvh] w-auto max-w-full rounded-control object-contain"
      />
      <p className="type-search">{createImage.description}</p>
    </div>
  )
}

/** Reveal a submission once. History reads and status changes leave the reader in place. */
export function AssetsPanel({ items, submittedId, disconnected }: AssetsPanelProps) {
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (submittedId !== null) list.current?.scrollIntoView({ block: 'start' })
  }, [submittedId])

  return (
    <section
      aria-label="Assets"
      className="min-w-0 flex-1 text-on-action max-md:flex-none max-md:py-6 md:overflow-y-auto md:overscroll-contain"
    >
      {disconnected && (
        <p
          role="alert"
          className="sticky top-0 z-10 bg-amber-100 px-5 py-3 text-center text-control text-amber-950"
        >
          History unavailable. Reconnecting…
        </p>
      )}
      {items === null && !disconnected && (
        <p role="status" className="grid h-full place-items-center text-white/70">
          Loading history…
        </p>
      )}
      {items?.length === 0 && <Introduction />}
      <div ref={list} className="divide-y divide-white/10">
        {items?.map((item) => (
          <Asset key={item.id} item={item} />
        ))}
      </div>
    </section>
  )
}
