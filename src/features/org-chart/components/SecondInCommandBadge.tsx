import { getSecondInCommandBadge, type OrgNode } from '../types'

type Size = 'xs' | 'sm' | 'md'
type Surface = 'dark' | 'light'

type Props = {
  node: Pick<OrgNode, 'second_in_command_scopes'>
  size?: Size
  /** `dark` = nodos holográficos; `light` = tarjetas claras. */
  surface?: Surface
  className?: string
}

const toneClass: Record<Surface, string> = {
  dark: 'border-violet-400/50 bg-violet-400/12 text-violet-200',
  light: 'border-violet-500/40 bg-violet-50 text-violet-700',
}

const sizeClass: Record<Size, { shell: string; icon: string }> = {
  xs: {
    shell: 'gap-1 px-1.5 py-0.5 text-[8px] tracking-[0.12em]',
    icon: 'size-2',
  },
  sm: {
    shell: 'gap-1 px-2 py-0.5 text-[9px] tracking-[0.14em]',
    icon: 'size-2.5',
  },
  md: {
    shell: 'gap-1 px-2 py-0.5 text-[10px] tracking-[0.12em]',
    icon: 'size-2.5',
  },
}

/**
 * Píldora «2.º al mando»: la persona es segunda al mando de su responsable
 * según Planta Activa de Orbit. La unidad se ve en el título (hover).
 */
export function SecondInCommandBadge({
  node,
  size = 'sm',
  surface = 'dark',
  className,
}: Props) {
  const badge = getSecondInCommandBadge(node)
  if (!badge) return null

  const sizing = sizeClass[size]

  return (
    <span
      className={[
        'inline-flex max-w-full items-center rounded-full border font-bold uppercase',
        toneClass[surface],
        sizing.shell,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      title={badge.title}
      aria-label={badge.title}
    >
      {/* Dos galones: insignia de rango, legible a tamaño mínimo. */}
      <svg
        viewBox="0 0 10 10"
        className={['shrink-0', sizing.icon].join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M1.5 4 5 1.5 8.5 4" />
        <path d="M1.5 8 5 5.5 8.5 8" />
      </svg>
      <span className="min-w-0 truncate">{badge.label}</span>
    </span>
  )
}
