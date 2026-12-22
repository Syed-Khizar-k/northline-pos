import clsx from 'clsx'
import type { CSSProperties } from 'react'
import { photoUrl } from '../lib/api'

/**
 * A dish's picture: its photo when it has one, otherwise its icon (an emoji) or first letter on a
 * tinted tile. `className` sets the size, corner radius and text size.
 */
export function Dish({ item, className, style }: { item: { name: string; emoji?: string; photo?: string | null }; className?: string; style?: CSSProperties }) {
  if (item.photo) return <img src={photoUrl(item.photo)} alt="" loading="lazy" decoding="async" className={clsx('shrink-0 bg-surface-2 object-cover', className)} />
  return (
    <span className={clsx('flex shrink-0 items-center justify-center leading-none', className)} style={style} aria-hidden>
      {item.emoji || item.name[0]}
    </span>
  )
}
