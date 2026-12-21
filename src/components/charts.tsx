import { ArrowDownRight, ArrowUpRight } from '@phosphor-icons/react'
import clsx from 'clsx'
import type { ReactNode } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { SERIES } from './series'

export interface SeriesDef {
  key: string
  name: string
  color: string
  dashed?: boolean
}

const tick = { fontSize: 11, fill: 'var(--text-2)' }

interface TipProps {
  active?: boolean
  label?: string | number
  payload?: { name: string; value: number; color?: string; dataKey: string; payload: Record<string, unknown> }[]
  fmt: (n: number) => string
  series: SeriesDef[]
  labelFmt?: (l: string) => string
}
function ChartTip({ active, label, payload, fmt, series, labelFmt }: TipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg bg-surface px-3 py-2 text-xs shadow-pop">
      <p className="mb-1 font-semibold text-ink">{labelFmt ? labelFmt(String(label)) : label}</p>
      {payload.map((p) => {
        const s = series.find((x) => x.key === p.dataKey)
        return (
          <div key={p.dataKey} className="flex items-center gap-2 py-0.5 text-ink-2">
            <span className="h-2 w-2 rounded-full" style={{ background: s?.color }} />
            <span>{s?.name ?? p.name}</span>
            <span className="tnum ml-auto pl-4 font-semibold text-ink">{fmt(p.value)}</span>
          </div>
        )
      })}
    </div>
  )
}

export function Legend({ series }: { series: SeriesDef[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2">
      {series.map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
          {s.name}
        </span>
      ))}
    </div>
  )
}

interface ChartProps {
  data: Record<string, string | number>[]
  xKey: string
  series: SeriesDef[]
  fmt: (n: number) => string
  axisFmt?: (n: number) => string
  labelFmt?: (l: string) => string
  xFmt?: (l: string) => string
  height?: number
  interval?: number | 'preserveStartEnd'
}

export function Bars({ data, xKey, series, fmt, axisFmt, labelFmt, xFmt, height = 240, interval, stacked }: ChartProps & { stacked?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="28%" barGap={2}>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey={xKey} tickLine={false} axisLine={{ stroke: 'var(--axis)' }} tick={tick} interval={interval} tickMargin={6} minTickGap={8} tickFormatter={xFmt} />
        <YAxis tickLine={false} axisLine={false} tick={tick} tickFormatter={axisFmt ?? fmt} width={42} />
        <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTip fmt={fmt} series={series} labelFmt={labelFmt} />} />
        {series.map((s, i) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.name}
            fill={s.color}
            stackId={stacked ? 'a' : undefined}
            stroke={stacked ? 'var(--surface)' : undefined}
            strokeWidth={stacked ? 2 : 0}
            radius={!stacked || i === series.length - 1 ? [4, 4, 0, 0] : 0}
            maxBarSize={26}
            isAnimationActive={false}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}

export function Trend({ data, xKey, series, fmt, axisFmt, labelFmt, xFmt, height = 240, interval = 'preserveStartEnd', area }: ChartProps & { area?: boolean }) {
  const common = (
    <>
      <CartesianGrid vertical={false} stroke="var(--grid)" />
      <XAxis dataKey={xKey} tickLine={false} axisLine={{ stroke: 'var(--axis)' }} tick={tick} interval={interval} tickMargin={6} minTickGap={32} tickFormatter={xFmt} />
      <YAxis tickLine={false} axisLine={false} tick={tick} tickFormatter={axisFmt ?? fmt} width={42} />
      <Tooltip cursor={{ stroke: 'var(--axis)', strokeWidth: 1 }} content={<ChartTip fmt={fmt} series={series} labelFmt={labelFmt} />} />
    </>
  )
  const dot = { r: 4, strokeWidth: 2, stroke: 'var(--surface)' }
  return (
    <ResponsiveContainer width="100%" height={height}>
      {area ? (
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          {common}
          {series.map((s) => (
            <Area key={s.key} dataKey={s.key} name={s.name} type="monotone" stroke={s.color} strokeWidth={2} fill={s.color} fillOpacity={0.1} activeDot={dot} isAnimationActive={false} />
          ))}
        </AreaChart>
      ) : (
        <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          {common}
          {series.map((s) => (
            <Line key={s.key} dataKey={s.key} name={s.name} type="monotone" stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? '4 4' : undefined} dot={false} activeDot={dot} isAnimationActive={false} />
          ))}
        </LineChart>
      )}
    </ResponsiveContainer>
  )
}

/** Ranked horizontal bars — plain HTML, value always printed so colour never carries meaning alone. */
export function BarList({
  rows,
  fmt,
  color = SERIES[0],
  showShare,
}: {
  rows: { label: ReactNode; value: number; color?: string; sub?: string }[]
  fmt: (n: number) => string
  color?: string
  showShare?: boolean
}) {
  const max = Math.max(...rows.map((r) => r.value), 1)
  const total = rows.reduce((s, r) => s + r.value, 0) || 1
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => (
        <li key={i} title={`${fmt(r.value)} · ${((r.value / total) * 100).toFixed(1)}%`}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="truncate text-ink">{r.label}</span>
            <span className="tnum shrink-0 font-semibold text-ink">
              {fmt(r.value)}
              {showShare && <span className="ml-1.5 font-normal text-ink-3">{((r.value / total) * 100).toFixed(0)}%</span>}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full" style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, background: r.color ?? color }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Day × hour heatmap, single-hue sequential ramp. */
export function Heatmap({ rows, cols, values, fmt }: { rows: string[]; cols: string[]; values: number[][]; fmt: (n: number) => string }) {
  const max = Math.max(...values.flat(), 1)
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[560px] gap-[3px]" style={{ gridTemplateColumns: `44px repeat(${cols.length}, minmax(0, 1fr))` }}>
        <span />
        {cols.map((c) => (
          <span key={c} className="pb-1 text-center text-[11px] text-ink-2">
            {c}
          </span>
        ))}
        {rows.map((r, ri) => (
          <div key={r} className="contents">
            <span className="flex items-center text-xs text-ink-2">{r}</span>
            {cols.map((c, ci) => {
              const v = values[ri][ci]
              return (
                <div
                  key={c}
                  title={`${r} ${c} · ${fmt(v)}`}
                  className="h-8 rounded-md transition hover:ring-2 hover:ring-ink/30"
                  style={{ background: `color-mix(in oklab, var(--series-1) ${Math.round((v / max) * 92) + 4}%, var(--surface-2))` }}
                />
              )
            })}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-end gap-2 text-[11px] text-ink-2">
        Quiet
        <span className="h-2 w-28 rounded-full" style={{ background: 'linear-gradient(90deg, color-mix(in oklab, var(--series-1) 6%, var(--surface-2)), var(--series-1))' }} />
        Busy
      </div>
    </div>
  )
}

export function Stat({
  label,
  value,
  delta,
  hint,
  invert,
}: {
  label: string
  value: string
  delta?: number
  hint?: string
  /** true when a rise is bad news (e.g. labour cost) */
  invert?: boolean
}) {
  const up = (delta ?? 0) >= 0
  const good = invert ? !up : up
  return (
    <div className="min-w-0 rounded-xl bg-surface p-3.5 shadow-card sm:p-5">
      <p className="truncate text-[13px] text-ink-2">{label}</p>
      <p className="tnum mt-1.5 truncate text-[22px] leading-tight font-semibold tracking-tight text-ink sm:text-[26px]">{value}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
        {delta != null && (
          <span className={clsx('tnum inline-flex items-center gap-0.5 font-semibold', good ? 'text-good' : 'text-bad')}>
            {up ? <ArrowUpRight size={12} weight="bold" /> : <ArrowDownRight size={12} weight="bold" />}
            {Math.abs(delta).toFixed(1)}%
          </span>
        )}
        {hint && <span className="text-ink-2">{hint}</span>}
      </div>
    </div>
  )
}
