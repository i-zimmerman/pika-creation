import { Link, NavLink } from 'react-router'
import avatar from '@/shared/assets/avatar.jpg'
import mark from '@/shared/assets/mark.png'
import { appsPath, secondarySections } from '@/shared/config/navigation'
import { Icon } from '@/shared/ui'

const sections = [
  { path: appsPath, label: 'Create', icon: 'create' },
  ...secondarySections,
] as const

/** Shared navigation. The Create tab also covers individual app screens. */
export function Sidebar({ studio = false }: { studio?: boolean }) {
  const frame = studio
    ? 'w-[72px]'
    : 'sticky top-0 h-dvh min-h-[444px] w-rail gap-4 rounded-control border border-rail-border bg-rail compact:min-h-[340px] compact:gap-2'
  const active = studio ? 'bg-heading text-white' : 'bg-active text-white'
  const inactive = studio ? 'text-description' : 'text-icon'

  return (
    <aside
      className={`z-10 flex shrink-0 flex-col items-center pt-5 pr-4 pb-4 pl-3 compact:py-2 ${frame}`}
    >
      <Link
        to={appsPath}
        aria-label="Pika Apps"
        className={`relative grid w-target shrink-0 place-items-center rounded-control ${studio ? 'h-12' : 'h-target'}`}
      >
        <img src={mark} width="28" height="19" alt="" />
        {studio && <span className="absolute -bottom-4 h-px w-3 bg-outline compact:-bottom-1" />}
      </Link>
      <nav
        aria-label="Main"
        className={`flex flex-1 flex-col gap-4 compact:gap-1 ${studio ? 'mt-8 mb-3.5 compact:my-2' : ''}`}
      >
        {sections.map(({ path, label, icon }) => (
          <NavLink
            key={path}
            to={path}
            aria-label={label}
            className={({ isActive }) =>
              `group relative grid size-target place-items-center rounded-control transition-colors focus-visible:outline-ink ${
                isActive ? active : `${inactive} hover:bg-selected hover:text-active`
              }
              ${studio && icon === 'jobs' ? 'mt-4 compact:mt-1' : ''} ${studio && icon === 'discover' ? 'mt-auto' : ''}`
            }
          >
            {studio && icon === 'jobs' && (
              <span className="absolute -top-4 h-px w-3 bg-outline compact:-top-1" />
            )}
            <Icon name={icon} />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-[calc(100%+6px)] z-10 rounded-lg bg-ink px-2.5 py-2 text-tooltip font-medium whitespace-nowrap text-on-action opacity-0 shadow-tooltip transition-opacity group-hover:opacity-100 group-hover:delay-200 group-focus-visible:opacity-100"
            >
              {label}
            </span>
          </NavLink>
        ))}
      </nav>
      <img
        src={avatar}
        width="40"
        height="40"
        className="size-10 shrink-0 rounded-full object-cover compact:hidden"
        alt=""
      />
    </aside>
  )
}
