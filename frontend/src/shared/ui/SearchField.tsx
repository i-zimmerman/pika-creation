import { useRef } from 'react'
import { Icon } from './Icon'

type SearchFieldProps = {
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
}

/** Controlled search with a keyboard-accessible clear action. */
export function SearchField({ label, placeholder, value, onChange }: SearchFieldProps) {
  const input = useRef<HTMLInputElement>(null)

  function clear() {
    onChange('')
    input.current?.focus()
  }

  return (
    <div
      role="search"
      className="flex h-search items-center gap-3 rounded-full bg-panel px-2 ring-1 ring-field transition-shadow hover:ring-outline focus-within:ring-2 focus-within:ring-ink/30"
    >
      <label className="relative flex min-w-0 flex-1 cursor-text items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-field text-icon">
          <Icon name="search" />
        </span>
        <input
          ref={input}
          type="search"
          aria-label={label}
          placeholder={placeholder}
          autoComplete="off"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !event.nativeEvent.isComposing) clear()
          }}
          className="peer min-w-0 flex-1 appearance-none type-search text-heading placeholder:text-placeholder focus-visible:outline-none max-sm:placeholder:text-transparent [&::-webkit-search-cancel-button]:hidden"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-[52px] hidden type-search text-placeholder max-sm:peer-placeholder-shown:block"
        >
          {label}
        </span>
      </label>
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={clear}
          className="grid size-10 shrink-0 place-items-center rounded-full text-2xl text-description transition-colors hover:bg-field hover:text-ink"
        >
          <span aria-hidden="true">×</span>
        </button>
      )}
    </div>
  )
}
