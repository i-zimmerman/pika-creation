import { useState } from 'react'
import type { Generation } from '@/entities/generation'

const statuses = {
  queued: { label: 'Queued', dot: 'bg-amber-300' },
  processing: { label: 'Processing', dot: 'bg-sky-300 motion-safe:animate-pulse' },
  succeeded: { label: 'Succeeded', dot: 'bg-emerald-300' },
  failed: { label: 'Failed', dot: 'bg-rose-300' },
}

const timestamp = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

/** One server snapshot. A missing preview does not change the generation status. */
export function Asset({ item }: { item: Generation }) {
  // A fresh server snapshot lets the browser request a transiently unavailable image again.
  const [missingPreview, setMissingPreview] = useState<Generation | null>(null)
  const { label, dot } = statuses[item.status]
  const title = `generation-${item.id}`

  return (
    <article
      aria-labelledby={title}
      className="px-[clamp(20px,3vw,40px)] pt-8 pb-16 text-white compact:py-5"
    >
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2
            id={title}
            className="text-card/7 font-medium wrap-anywhere whitespace-pre-wrap compact:text-body"
          >
            {item.prompt}
          </h2>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-control text-white/70">
            <span>{item.aspectRatio}</span>
            <span>{item.style}</span>
            <time dateTime={item.createdAt} className="border-l border-white/20 pl-3">
              {timestamp.format(new Date(item.createdAt))}
            </time>
          </p>
        </div>
        <p
          role="status"
          className="flex items-center gap-2 rounded-full bg-white/[0.07] px-3 py-1.5 text-tooltip font-medium tracking-copy"
        >
          <span className={`size-1.5 rounded-full ${dot}`} />
          {label}
        </p>
      </header>
      <figure className="@container mx-auto mt-[clamp(24px,6vh,55px)] grid aspect-[1187/668] w-full max-w-[1187px] place-items-center overflow-hidden rounded-control bg-white/[0.035] ring-4 ring-black/10">
        {item.status === 'failed' ? (
          <figcaption className="flex size-full flex-col items-center justify-center gap-[clamp(4px,1cqw,8px)] bg-white/[0.04] px-3 text-center">
            <h3 className="text-[clamp(14px,3.6cqw,24px)] leading-tight font-medium tracking-tight">
              Failed to generate an image
            </h3>
            <p className="text-[clamp(12px,2.5cqw,16px)] text-white/65">
              {item.error.code === 'mock_failed' ? 'Try a different prompt.' : item.error.message}
            </p>
          </figcaption>
        ) : item.status === 'succeeded' ? (
          missingPreview === item ? (
            <p role="alert">Image unavailable.</p>
          ) : (
            <img
              width="1187"
              height="668"
              loading="lazy"
              src={item.assetUrl}
              alt={`Generated image for “${item.prompt}”`}
              onError={() => setMissingPreview(item)}
              className="h-full w-full object-contain"
            />
          )
        ) : (
          <p className="flex items-center gap-3 text-body text-white/75">
            <span
              aria-hidden="true"
              className="size-5 rounded-full border-2 border-white/20 border-t-white motion-safe:animate-spin"
            />
            {item.status === 'queued' ? 'Waiting to start…' : 'Generating image…'}
          </p>
        )}
      </figure>
    </article>
  )
}
