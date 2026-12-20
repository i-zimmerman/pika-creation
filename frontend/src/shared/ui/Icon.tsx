import create from '@/shared/assets/icons/create.svg'
import projects from '@/shared/assets/icons/projects.svg'
import library from '@/shared/assets/icons/library.svg'
import jobs from '@/shared/assets/icons/jobs.svg'
import discover from '@/shared/assets/icons/discover.svg'
import search from '@/shared/assets/icons/search.svg'
import back from '@/shared/assets/icons/chevron-left.svg'
import ratio from '@/shared/assets/icons/aspect-ratio.svg'
import style from '@/shared/assets/icons/pen-sparkle.svg'

const large = { create, projects, library, jobs, discover }
const icons = { ...large, search, back, ratio, style }

type IconProps = {
  name: keyof typeof icons
}

/** Decorative Figma glyph, tinted by the parent control's text color. */
export function Icon({ name }: IconProps) {
  return (
    <span
      aria-hidden="true"
      className={`block shrink-0 bg-current mask-contain mask-center mask-no-repeat ${name in large ? 'size-5' : 'size-4'}`}
      style={{ maskImage: `url("${icons[name]}")` }}
    />
  )
}
