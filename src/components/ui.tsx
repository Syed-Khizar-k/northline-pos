import { CheckCircle, Info, WarningCircle, X } from '@phosphor-icons/react'
import clsx from 'clsx'
import type { ButtonHTMLAttributes, CSSProperties, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
import { initials } from '../lib/format'
import { useConfirmStore } from '../lib/confirm'
import { useStore } from '../store'
import { useDialog } from './dialog'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft'
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand text-on-brand hover:bg-brand-strong',
  secondary: 'bg-surface text-ink border border-line hover:bg-surface-2',
  ghost: 'text-ink-2 hover:bg-surface-2 hover:text-ink',
  danger: 'bg-bad-soft text-bad hover:brightness-95',
  soft: 'bg-brand-soft text-brand hover:brightness-95',
}
const SIZES = {
  sm: 'h-9 px-3 text-[13px] gap-1.5 rounded-lg',
  md: 'h-10 px-3.5 text-sm gap-2 rounded-lg',
  lg: 'h-12 px-4 text-[15px] gap-2 rounded-lg',
  xl: 'h-14 px-5 text-base gap-2.5 rounded-xl',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: keyof typeof SIZES }) {
  return (
    <button
      {...rest}
      className={clsx(
        'inline-flex shrink-0 items-center justify-center font-semibold whitespace-nowrap transition-colors disabled:opacity-45',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
    >
      {children}
    </button>
  )
}

export function IconButton({
  className,
  label,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      {...rest}
      aria-label={label}
      title={label}
      className={clsx(
        'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-45',
        className,
      )}
    >
      {children}
    </button>
  )
}

export function Card({ className, children, pad = true }: { className?: string; children: ReactNode; pad?: boolean }) {
  return (
    <section className={clsx('min-w-0 rounded-xl bg-surface shadow-card', pad && 'p-4 sm:p-5', className)}>{children}</section>
  )
}

/** Card that holds a table: clips the corners and scrolls sideways only if it really has to. */
export function TableCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Card pad={false} className={clsx('overflow-hidden', className)}>
      <div className="overflow-x-auto">{children}</div>
    </Card>
  )
}

export function CardTitle({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
        {sub && <p className="mt-0.5 text-[13px] text-ink-2">{sub}</p>}
      </div>
      {right}
    </div>
  )
}

type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'info' | 'brand'
const TONES: Record<Tone, string> = {
  neutral: 'bg-surface-2 text-ink-2',
  good: 'bg-good-soft text-good',
  warn: 'bg-warn-soft text-warn',
  bad: 'bg-bad-soft text-bad',
  info: 'bg-info-soft text-info',
  brand: 'bg-brand-soft text-brand',
}
export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap', TONES[tone], className)}>
      {children}
    </span>
  )
}

export function Avatar({ name, hue = 160, size = 36 }: { name: string; hue?: number; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: `hsl(${hue} 55% 50% / 0.16)`,
        color: `hsl(${hue} 55% var(--avatar-l, 32%))`,
      }}
    >
      {initials(name)}
    </span>
  )
}

export function PageHeader({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-col gap-3 sm:mb-5 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-[22px]">{title}</h1>
        {sub && <p className="mt-0.5 text-[13px] text-ink-2 sm:text-sm">{sub}</p>}
      </div>
      {children && <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx('mx-auto w-full max-w-[1500px] p-3 sm:p-5 lg:p-7', className)}>{children}</div>
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = 'md',
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
  size?: 'sm' | 'md'
}) {
  return (
    <div role="tablist" className="no-scrollbar inline-flex max-w-full overflow-x-auto rounded-lg bg-surface-3/70 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx(
            'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors',
            size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3 text-[13px]',
            value === o.value ? 'bg-surface text-ink shadow-[0_0_0_1px_var(--border)]' : 'text-ink-2 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

const fieldCls =
  'h-10 rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-3 transition-colors focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 disabled:bg-surface-2 disabled:text-ink-3'

const hasWidth = (c?: string) => /(^|\s)w-/.test(c ?? '')

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={clsx('block', className)}>
      <span className="mb-1.5 block text-[13px] font-medium text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-3">{hint}</span>}
    </label>
  )
}
export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={clsx(fieldCls, !hasWidth(className) && 'w-full', className)} />
}
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...rest} className={clsx(fieldCls, 'pr-8', !hasWidth(className) && 'w-full', className)}>
      {children}
    </select>
  )
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={clsx('relative h-6 w-11 shrink-0 rounded-full transition', checked ? 'bg-brand' : 'bg-surface-3')}
    >
      <span className={clsx('absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform', checked && 'translate-x-5')} />
    </button>
  )
}

export function Modal({
  open,
  onClose,
  title,
  sub,
  children,
  footer,
  width = 520,
}: {
  open: boolean
  onClose: () => void
  title?: ReactNode
  sub?: ReactNode
  children: ReactNode
  footer?: ReactNode
  width?: number
}) {
  const ref = useDialog<HTMLDivElement>(open, onClose)
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 animate-fade bg-black/50" onClick={onClose} />
      {/* phones: a sheet pinned to the bottom edge; larger screens: a centred dialog */}
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        className="relative flex max-h-[94dvh] outline-none w-full animate-sheet flex-col overflow-hidden rounded-t-2xl bg-surface shadow-pop sm:max-h-[90dvh] sm:max-w-[var(--modal-w)] sm:animate-fade sm:rounded-xl"
        style={{ '--modal-w': `${width}px` } as CSSProperties}
      >
        {title && (
          <header className="flex items-start justify-between gap-4 border-b border-line px-4 py-3.5 sm:px-5">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-ink sm:text-[17px]">{title}</h2>
              {sub && <p className="mt-0.5 text-[13px] text-ink-2">{sub}</p>}
            </div>
            <IconButton label="Close" onClick={onClose} className="-mr-2 -mt-1.5">
              <X size={18} weight="bold" />
            </IconButton>
          </header>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">{children}</div>
        {footer && (
          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
            {footer}
          </footer>
        )}
      </div>
    </div>
  )
}

export function Drawer({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const ref = useDialog<HTMLElement>(open, onClose)
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 animate-fade bg-black/50" onClick={onClose} />
      <aside ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} className="relative flex h-full outline-none w-full animate-slide flex-col bg-surface shadow-pop sm:max-w-[440px]">
        <header className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5">
          <h2 className="text-[17px] font-semibold">{title}</h2>
          <IconButton label="Close" onClick={onClose} className="-mr-2">
            <X size={18} weight="bold" />
          </IconButton>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">{children}</div>
        {footer && <footer className="flex gap-2 border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">{footer}</footer>}
      </aside>
    </div>
  )
}

/** Renders the dialog for `confirm()` (lib/confirm.ts). Mounted once in App. */
export function ConfirmHost() {
  const req = useConfirmStore((s) => s.request)
  return (
    <Modal
      open={!!req}
      onClose={() => req?.resolve(false)}
      title={req?.title}
      width={420}
      footer={
        <>
          <Button onClick={() => req?.resolve(false)}>Cancel</Button>
          <Button variant={req?.danger ? 'danger' : 'primary'} className={req?.danger ? '!bg-bad !text-surface' : undefined} onClick={() => req?.resolve(true)}>
            {req?.confirmLabel ?? 'Confirm'}
          </Button>
        </>
      }
    >
      <p className="text-sm text-ink-2">{req?.body}</p>
    </Modal>
  )
}

export function Empty({ icon, title, sub }: { icon: ReactNode; title: string; sub?: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-2 text-ink-3">{icon}</div>
      <p className="font-medium text-ink">{title}</p>
      {sub && <p className="mt-1 max-w-xs text-[13px] text-ink-2">{sub}</p>}
    </div>
  )
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts)
  const dismiss = useStore((s) => s.dismissToast)
  return (
    <div role="status" className="pointer-events-none fixed inset-x-3 bottom-20 z-[60] flex flex-col items-center gap-2 md:bottom-5">
      {toasts.map((t) => (
        <button
          key={t.id}
          onClick={() => dismiss(t.id)}
          className="pointer-events-auto flex max-w-full animate-fade items-center gap-2.5 rounded-lg bg-side px-3.5 py-2.5 text-left text-sm font-medium text-white shadow-pop"
        >
          {t.kind === 'success' ? (
            <CheckCircle size={20} weight="fill" className="text-[#53c556]" />
          ) : t.kind === 'error' ? (
            <WarningCircle size={20} weight="fill" className="text-[#f07a7b]" />
          ) : (
            <Info size={20} weight="fill" className="text-[#6aabf1]" />
          )}
          {t.text}
        </button>
      ))}
    </div>
  )
}

/** table primitives */
export const th = 'px-3 sm:px-4 py-2.5 text-left text-xs font-medium text-ink-2 whitespace-nowrap border-b border-line'
export const td = 'px-3 sm:px-4 py-3 text-sm text-ink align-middle'
export const tr = 'border-t border-line first:border-t-0 hover:bg-surface-2/70'
