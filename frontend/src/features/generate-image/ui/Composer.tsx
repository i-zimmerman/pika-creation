import { useState } from 'react'
import { Link } from 'react-router'
import { createImage } from '@/entities/app'
import { aspectRatios, styles, type GenerationInput } from '@/entities/generation'
import google from '@/shared/assets/models/google.svg'
import { appsPath } from '@/shared/config/navigation'
import { Icon, OptionPicker } from '@/shared/ui'

type ComposerProps = {
  blocked: boolean
  generating: boolean
  message: string
  onGenerate: (input: GenerationInput) => void
}

/** Keep the draft independent of the immutable inputs in the assets panel. */
export function Composer({ blocked, generating, message, onGenerate }: ComposerProps) {
  const [prompt, setPrompt] = useState('')
  const [aspectRatio, setAspectRatio] = useState<GenerationInput['aspectRatio']>(aspectRatios[0])
  const [style, setStyle] = useState<GenerationInput['style']>(styles[0])
  const canGenerate = !blocked && prompt.trim().length > 0

  return (
    <form
      aria-label="Image generation"
      className="flex min-w-0 flex-1 flex-col pb-3 text-active"
      onSubmit={(event) => {
        event.preventDefault()
        if (canGenerate) onGenerate({ prompt, aspectRatio, style })
      }}
    >
      <header className="grid h-20 shrink-0 grid-cols-[48px_1fr_70px] max-[442px]:grid-cols-[32px_1fr_32px] items-center px-3 pt-1 compact:h-12">
        <Link
          to={appsPath}
          aria-label="Back to Apps"
          className="grid size-8 place-items-center rounded-full hover:bg-selected"
        >
          <Icon name="back" />
        </Link>
        <h1 className="justify-self-center rounded-full bg-panel py-2.5 pr-3 pl-4 type-app-title shadow-app-title">
          {createImage.title}
        </h1>
      </header>
      <div className="flex flex-1 flex-col gap-6 px-4 pt-4 compact:gap-2 compact:pt-1">
        <div className="flex h-16 shrink-0 items-center justify-between rounded-control bg-field p-3 pl-4 type-setting max-[370px]:px-2 max-[370px]:text-tooltip">
          <div className="flex flex-col gap-0.5">
            <span className="font-normal text-description">Image Model</span>
            <span>
              {createImage.model} <span className="font-normal text-description">(Mock)</span>
            </span>
          </div>
          <span className="grid size-10 place-items-center rounded-control bg-panel">
            <img src={google} alt="" className="size-5" />
          </span>
        </div>
        <textarea
          aria-label="Prompt"
          aria-description={
            prompt === ''
              ? 'Press Tab to use the example prompt.'
              : 'Press Enter to generate or Shift+Enter for a new line.'
          }
          aria-required="true"
          enterKeyHint="send"
          required
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            if (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return
            if (event.key === 'Tab' && prompt === '') {
              event.preventDefault()
              setPrompt(event.currentTarget.placeholder)
            } else if (event.key === 'Enter') {
              event.preventDefault()
              if (canGenerate && !event.repeat) event.currentTarget.form?.requestSubmit()
            }
          }}
          placeholder="A tiny astronaut exploring a bioluminescent forest."
          className="min-h-20 flex-1 resize-none rounded-control bg-field p-3 text-control tracking-copy text-heading transition-shadow placeholder:text-placeholder hover:ring-1 hover:ring-outline focus:ring-2 focus:ring-ink/25 focus:outline-none max-md:text-body compact:min-h-16"
        />
        {message && (
          <p role="alert" className="text-control text-red-800">
            {message}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 max-[474px]:grid-cols-[2fr_3fr]">
          <OptionPicker
            label="Aspect ratio"
            icon={<Icon name="ratio" />}
            options={aspectRatios}
            value={aspectRatio}
            onChange={setAspectRatio}
          />
          <OptionPicker
            label="Style"
            icon={<Icon name="style" />}
            options={styles}
            value={style}
            onChange={setStyle}
          />
        </div>
        <button
          type="submit"
          disabled={!canGenerate}
          className="-mx-1 h-14 shrink-0 rounded-full bg-action text-[15px]/[18px] font-medium text-on-action transition-colors enabled:hover:bg-active enabled:active:bg-heading disabled:text-on-action/75 [font-stretch:105%] focus-visible:outline-ink"
        >
          {generating ? 'Generating…' : 'Generate'}
        </button>
      </div>
    </form>
  )
}
