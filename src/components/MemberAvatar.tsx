const SIZES = {
  sm: 'h-7 w-7 border-2 border-zinc-900 text-[10px]',
  md: 'h-10 w-10 border border-zinc-700 text-xs',
  lg: 'h-12 w-12 border border-zinc-700 text-sm',
} as const

export type MemberAvatarSize = keyof typeof SIZES

function initialsOf(name: string | null | undefined): string {
  const trimmed = name?.trim()
  if (!trimmed) return '?'
  return trimmed
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

interface MemberAvatarProps {
  name: string | null | undefined
  avatarUrl: string | null | undefined
  title?: string
  size?: MemberAvatarSize
}

/** Avatar circolare con fallback alle iniziali del nome. */
export function MemberAvatar({ name, avatarUrl, title, size = 'sm' }: MemberAvatarProps) {
  const sizeClasses = SIZES[size]

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt=""
        title={title}
        referrerPolicy="no-referrer"
        className={`shrink-0 rounded-full object-cover ${sizeClasses}`}
      />
    )
  }

  return (
    <span
      title={title}
      className={`flex shrink-0 items-center justify-center rounded-full bg-zinc-700 font-bold text-zinc-200 ${sizeClasses}`}
    >
      {initialsOf(name)}
    </span>
  )
}
