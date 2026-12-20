import { useId } from 'react'
import { Link } from 'react-router'
import type { CreationApp } from '../createImage'

/** A single focusable link for the cover, app name and caption. */
export function AppCard({ title, description, cover, to }: CreationApp) {
  const descriptionId = useId()

  return (
    <Link
      to={to}
      aria-label={title}
      aria-describedby={descriptionId}
      className="group block w-full max-w-card rounded-control text-heading compact:max-w-60"
    >
      <div className="overflow-hidden rounded-thumbnail">
        <img
          src={cover}
          alt=""
          width="379"
          height="284"
          className="block h-auto w-full transition-transform duration-300 ease-out motion-safe:group-hover:scale-[1.025]"
        />
      </div>
      <h2 className="type-card-title mt-card-caption -translate-y-px compact:mt-3">{title}</h2>
      <p id={descriptionId} className="type-card-description mt-1 -translate-y-px text-description">
        {description}
      </p>
    </Link>
  )
}
