import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Icon } from './Icon'

type OptionPickerProps<T extends string> = {
  label: string
  icon: ReactNode
  options: readonly T[]
  value: T
  onChange: (value: T) => void
}

/** Compact, single-choice list that opens above a bottom-aligned control. */
export function OptionPicker<T extends string>({
  label,
  icon,
  options,
  value,
  onChange,
}: OptionPickerProps<T>) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const option = useRef<HTMLLIElement>(null)
  const [cursor, setCursor] = useState<number | null>(null)
  const open = cursor !== null

  useEffect(() => {
    if (open) option.current?.focus({ preventScroll: true })
  }, [open, cursor])

  function close() {
    setCursor(null)
    trigger.current?.focus({ preventScroll: true })
  }

  return (
    <div
      className="relative min-w-0 type-setting max-[370px]:text-tooltip"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setCursor(null)
      }}
    >
      <button
        type="button"
        ref={trigger}
        aria-label={`${label}: ${value}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        className="flex h-12 w-full items-center gap-1.5 rounded-control bg-field px-4 max-[474px]:px-2 transition-colors hover:bg-selected aria-expanded:bg-outline"
        onClick={() => setCursor(open ? null : options.indexOf(value))}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            setCursor(options.indexOf(value))
          }
        }}
      >
        <span className="text-icon max-[474px]:hidden">{icon}</span>
        <span>{value}</span>
        <span className={`ml-auto text-icon ${open ? 'rotate-90' : '-rotate-90'}`}>
          <Icon name="back" />
        </span>
      </button>
      {open && (
        <ul
          id={id}
          role="listbox"
          aria-label={label}
          className="absolute -inset-x-px bottom-[calc(100%+10px)] z-10 grid gap-0.5 rounded-control bg-panel p-1.5 shadow-menu"
          onKeyDown={(event) => {
            switch (event.key) {
              case 'Escape':
                close()
                break
              case 'Home':
                setCursor(0)
                break
              case 'End':
                setCursor(options.length - 1)
                break
              case 'ArrowDown':
                setCursor((cursor + 1) % options.length)
                break
              case 'ArrowUp':
                setCursor((cursor + options.length - 1) % options.length)
                break
              case ' ':
              case 'Enter':
                option.current?.click()
                break
              default:
                return
            }
            event.preventDefault()
          }}
        >
          {options.map((choice, index) => (
            <li
              key={choice}
              ref={cursor === index ? option : null}
              role="option"
              aria-selected={choice === value}
              tabIndex={-1}
              className="cursor-pointer rounded-lg px-3 py-2.5 hover:bg-selected focus-visible:bg-selected focus-visible:outline-none aria-selected:bg-field"
              onClick={() => {
                onChange(choice)
                close()
              }}
            >
              {choice}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
