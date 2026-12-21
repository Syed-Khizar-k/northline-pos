import { DownloadSimple, LockKey } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { BarList, Bars, Heatmap, Legend, Stat, Trend } from '../components/charts'
import { SERIES } from '../components/series'
import type { SeriesDef } from '../components/charts'
import { Avatar, Badge, Button, Card, CardTitle, Input, Page, PageHeader, Segmented, td, th, tr } from '../components/ui'
import { delta, sum, todaySales } from '../lib/analytics'
import { downloadCsv, fmtDate, fmtDateLong, hourLabel, idSeed, money, money0, moneyCompact, mulberry32, parseKey, pct, ratio, round2 } from '../lib/format'
import { useT } from '../lib/i18n'
import { getProvince, taxCode, taxesFor } from '../lib/tax'
import { useStore } from '../store'

type Tab = 'sales' | 'menu' | 'team' | 'tax' | 'eod'
const ALCOHOL = ['Beer & Cider', 'Wine', 'Cocktails']

export default function Reports() {
  const t = useT()
  const [tab, setTab] = useState<Tab>('sales')
  const [range, setRange] = useState<'7' | '30' | '90'>('30')
  const history = useStore((s) => s.history)
  const businessDay = useStore((s) => s.day)
  const n = Number(range)
  const cur = history.slice(-n)
  const prev = n < 90 ? history.slice(-2 * n, -n) : []

  return (
    <Page>
      <PageHeader title={t('Reports')} sub={tab === 'eod' ? fmtDateLong(businessDay) : cur.length ? `${fmtDate(cur[0].date)} – ${fmtDate(cur[cur.length - 1].date)} · completed business days` : 'Figures appear after your first completed business day'}>
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'sales', label: 'Sales' },
            { value: 'menu', label: 'Menu' },
            { value: 'team', label: 'Team & labour' },
            { value: 'tax', label: 'Taxes & payments' },
            { value: 'eod', label: 'End of day' },
          ]}
        />
        {tab !== 'eod' && (
          <Segmented value={range} onChange={setRange} options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} />
        )}
      </PageHeader>
      {tab === 'sales' && <Sales cur={cur} prev={prev} />}
      {tab === 'menu' && <MenuMix cur={cur} />}
      {tab === 'team' && <Team cur={cur} />}
      {tab === 'tax' && <Tax cur={cur} />}
      {tab === 'eod' && <EndOfDay />}
    </Page>
  )
}

type Days = ReturnType<typeof useStore.getState>['history']

function Sales({ cur, prev }: { cur: Days; prev: Days }) {
  const net = sum(cur, (d) => d.net)
  const orders = sum(cur, (d) => d.orders)
  const guests = sum(cur, (d) => d.guests)
  const pNet = sum(prev, (d) => d.net)
  const pOrders = sum(prev, (d) => d.orders)
  const pGuests = sum(prev, (d) => d.guests)
  const has = prev.length > 0
  const hint = has ? 'vs. previous period' : 'Full history shown'

  const series: SeriesDef[] = [
    { key: 'net', name: 'This period', color: SERIES[0] },
    ...(has ? [{ key: 'prev', name: 'Previous period', color: 'var(--text-3)', dashed: true }] : []),
  ]
  const trend = cur.map((d, i) => ({ day: d.date, net: Math.round(d.net), ...(has ? { prev: Math.round(prev[i]?.net ?? 0) } : {}) }))

  const hours = Array.from({ length: 17 }, (_, i) => i + 7)
  const dows = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const heat = dows.map((_, di) => {
    const days = cur.filter((d) => (parseKey(d.date).getDay() + 6) % 7 === di)
    return hours.map((h) => (days.length ? sum(days, (d) => d.byHour[h]) / days.length : 0))
  })
  const categories = useStore((s) => s.categories)
  const cats = [...new Set([...categories, ...cur.flatMap((d) => Object.keys(d.byCategory))])].map((c) => ({ label: c, value: sum(cur, (d) => d.byCategory[c] ?? 0) })).sort((a, b) => b.value - a.value)
  const best = [...cur].sort((a, b) => b.net - a.net)[0]

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat label="Net sales" value={money0(net)} delta={has ? delta(net, pNet) : undefined} hint={hint} />
        <Stat label="Orders" value={String(orders)} delta={has ? delta(orders, pOrders) : undefined} hint={hint} />
        <Stat label="Average cheque" value={money(net / orders)} delta={has ? delta(net / orders, pNet / pOrders) : undefined} hint={hint} />
        <Stat label="Guests served" value={String(guests)} delta={has ? delta(guests, pGuests) : undefined} hint={hint} />
      </div>

      <Card className="mt-4">
        <CardTitle title="Net sales trend" sub={best ? `Best day: ${fmtDate(best.date, { weekday: 'long', month: 'short', day: 'numeric' })} at ${money0(best.net)}` : 'Appears after your first completed business day'} right={has ? <Legend series={series} /> : undefined} />
        <Trend data={trend} xKey="day" series={series} fmt={money0} axisFmt={moneyCompact} labelFmt={(l) => fmtDate(l, { weekday: 'short', month: 'short', day: 'numeric' })} xFmt={(l) => fmtDate(l)} height={280} />
      </Card>

      <div className="mt-3 sm:mt-4 grid gap-3 sm:gap-4 xl:grid-cols-[1fr_1.3fr]">
        <Card>
          <CardTitle title="Sales by category" sub="Share of net sales" />
          <BarList rows={cats} fmt={money0} showShare />
        </Card>
        <Card>
          <CardTitle title="When you're busiest" sub="Average net sales per hour, by day of week" />
          <Heatmap rows={dows} cols={hours.map(hourLabel)} values={heat} fmt={money0} />
        </Card>
      </div>
    </>
  )
}

function MenuMix({ cur }: { cur: Days }) {
  const menu = useStore((s) => s.menu)
  const rows = useMemo(() => {
    const out = menu.map((m) => {
      const peers = menu.filter((x) => x.category === m.category)
      const w = (x: typeof m) => (x.popular ? 3 : 1) * (0.8 + mulberry32(Number(x.id.slice(1)) * 31)() * 0.5)
      const share = w(m) / sum(peers, w)
      const revenue = sum(cur, (d) => d.byCategory[m.category] ?? 0) * share
      const qty = Math.round(revenue / m.price)
      return { m, qty, revenue: qty * m.price, profit: qty * (m.price - m.cost), margin: ((m.price - m.cost) / m.price) * 100 }
    })
    const avgQty = sum(out, (r) => r.qty) / out.length
    const avgUnit = sum(out, (r) => r.profit) / sum(out, (r) => r.qty)
    return out
      .map((r) => {
        const popular = r.qty >= avgQty * 0.7
        const profitable = r.m.price - r.m.cost >= avgUnit
        return { ...r, cls: popular && profitable ? 'Star' : popular ? 'Plowhorse' : profitable ? 'Puzzle' : 'Dog' }
      })
      .sort((a, b) => b.revenue - a.revenue)
  }, [menu, cur])
  const tone = { Star: 'good', Plowhorse: 'info', Puzzle: 'warn', Dog: 'bad' } as const
  const advice = { Star: 'Protect and promote', Plowhorse: 'Popular — nudge the price', Puzzle: 'Profitable — sell it harder', Dog: 'Rework or remove' }
  const cost = sum(rows, (r) => r.revenue - r.profit)
  const revenue = sum(rows, (r) => r.revenue)

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {(['Star', 'Plowhorse', 'Puzzle', 'Dog'] as const).map((c) => (
          <div key={c} className="rounded-xl bg-surface p-3.5 shadow-card sm:p-5">
            <Badge tone={tone[c]}>{c}</Badge>
            <p className="tnum mt-2 text-[22px] leading-tight font-semibold sm:text-[26px]">{rows.filter((r) => r.cls === c).length}</p>
            <p className="mt-1 text-xs text-ink-2">{advice[c]}</p>
          </div>
        ))}
      </div>
      <Card pad={false} className="mt-3 sm:mt-4 overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-4 sm:px-5">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold">Product mix & menu engineering</h3>
            <p className="text-[13px] text-ink-2">
              Food & beverage cost {pct((cost / revenue) * 100)} of sales · modelled from category sales (item-level data arrives with the backend)
            </p>
          </div>
          <Button size="sm" onClick={() => downloadCsv('product-mix.csv', [['Item', 'Category', 'Qty', 'Revenue', 'Profit', 'Margin %', 'Class'], ...rows.map((r) => [r.m.name, r.m.category, r.qty, round2(r.revenue), round2(r.profit), r.margin.toFixed(1), r.cls])])}>
            <DownloadSimple size={14} /> CSV
          </Button>
        </div>
        <div className="max-h-[560px] overflow-auto">
          <table className="w-full">
            <thead className="sticky top-0 bg-surface">
              <tr>
                <th className={th}>Item</th>
                <th className={`${th} hidden md:table-cell`}>Category</th>
                <th className={`${th} text-right`}>Qty</th>
                <th className={`${th} text-right`}>Revenue</th>
                <th className={`${th} hidden text-right sm:table-cell`}>Gross profit</th>
                <th className={`${th} hidden text-right md:table-cell`}>Margin</th>
                <th className={th}>Class</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.m.id} className={tr}>
                  <td className={td}>
                    <span className="font-medium">{r.m.name}</span>
                  </td>
                  <td className={`${td} hidden text-ink-2 md:table-cell`}>{r.m.category}</td>
                  <td className={`${td} tnum text-right`}>{r.qty}</td>
                  <td className={`${td} tnum text-right font-semibold`}>{money0(r.revenue)}</td>
                  <td className={`${td} tnum hidden text-right sm:table-cell`}>{money0(r.profit)}</td>
                  <td className={`${td} tnum hidden text-right text-ink-2 md:table-cell`}>{pct(r.margin, 0)}</td>
                  <td className={td}>
                    <Badge tone={tone[r.cls as keyof typeof tone]}>{r.cls}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}

function Team({ cur }: { cur: Days }) {
  const employees = useStore((s) => s.employees)
  const settings = useStore((s) => s.settings)
  const net = sum(cur, (d) => d.net)
  const labour = sum(cur, (d) => d.labour)
  const tips = sum(cur, (d) => d.tips)
  const orders = sum(cur, (d) => d.orders)
  const floor = employees.filter((e) => ['Server', 'Bartender'].includes(e.role) && e.status === 'active')
  const weights = floor.map((e) => 0.8 + mulberry32(idSeed(e.id) * 13 + cur.length)() * 0.5)
  const wSum = weights.reduce((a, b) => a + b, 0)
  const rows = floor
    .map((e, i) => {
      const share = ratio(weights[i], wSum)
      const chequeAdj = 0.92 + mulberry32(idSeed(e.id) * 7)() * 0.18
      const o = Math.round((orders * share) / chequeAdj)
      return { e, sales: net * share, orders: o, cheque: ratio(net * share, o), tips: tips * share * (e.role === 'Bartender' ? 0.85 : 1) }
    })
    .sort((a, b) => b.sales - a.sales)
  const labourTrend = cur.map((d) => ({ day: d.date, pct: round2(ratio(d.labour, d.net) * 100) }))

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat label="Labour cost" value={money0(labour)} hint={`${cur.length} days`} />
        <Stat label="Labour % of sales" value={pct(ratio(labour, net) * 100)} hint={`Target ${settings.labourTargetPct}% or lower`} />
        <Stat label="Tips collected" value={money0(tips)} hint={`${pct(ratio(tips, net) * 100)} of net sales`} />
        <Stat label="Sales per labour dollar" value={money(ratio(net, labour))} hint="Net sales ÷ labour cost" />
      </div>
      <div className="mt-3 sm:mt-4 grid gap-3 sm:gap-4 xl:grid-cols-2">
        <Card>
          <CardTitle title="Labour as a share of sales" sub="Daily labour cost ÷ net sales" />
          <Trend data={labourTrend} xKey="day" series={[{ key: 'pct', name: 'Labour %', color: SERIES[1] }]} fmt={(v) => pct(v)} axisFmt={(v) => `${v}%`} labelFmt={(l) => fmtDate(l, { weekday: 'short', month: 'short', day: 'numeric' })} xFmt={(l) => fmtDate(l)} height={260} />
        </Card>
        <Card>
          <CardTitle title="Sales by server" sub="Net sales attributed to each team member" />
          <Bars data={rows.map((r) => ({ name: r.e.name.split(' ')[0], sales: Math.round(r.sales) }))} xKey="name" series={[{ key: 'sales', name: 'Net sales', color: SERIES[0] }]} fmt={money0} axisFmt={moneyCompact} height={260} />
        </Card>
      </div>
      <Card pad={false} className="mt-3 sm:mt-4 overflow-hidden">
        <table className="w-full">
          <thead>
            <tr>
              <th className={th}>Team member</th>
              <th className={`${th} text-right`}>Net sales</th>
              <th className={`${th} hidden text-right sm:table-cell`}>Orders</th>
              <th className={`${th} hidden text-right md:table-cell`}>Avg cheque</th>
              <th className={`${th} text-right`}>Tips</th>
              <th className={`${th} hidden text-right sm:table-cell`}>Tip %</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.e.id} className={tr}>
                <td className={td}>
                  <div className="flex items-center gap-3">
                    <span className="hidden sm:block">
                      <Avatar name={r.e.name} hue={r.e.hue} size={32} />
                    </span>
                    <div>
                      <p className="font-medium">{r.e.name}</p>
                      <p className="text-xs text-ink-2">{r.e.role}</p>
                    </div>
                  </div>
                </td>
                <td className={`${td} tnum text-right font-semibold`}>{money0(r.sales)}</td>
                <td className={`${td} tnum hidden text-right sm:table-cell`}>{r.orders}</td>
                <td className={`${td} tnum hidden text-right md:table-cell`}>{money(r.cheque)}</td>
                <td className={`${td} tnum text-right`}>{money0(r.tips)}</td>
                <td className={`${td} tnum hidden text-right text-ink-2 sm:table-cell`}>{pct((r.tips / r.sales) * 100)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  )
}

function Tax({ cur }: { cur: Days }) {
  const settings = useStore((s) => s.settings)
  const prov = getProvince(settings.province)
  const alcohol = sum(cur, (d) => sum(ALCOHOL, (c) => d.byCategory[c] ?? 0))
  const food = sum(cur, (d) => d.net) - alcohol
  const rows = taxesFor(taxCode(settings)).map((x) => {
    const base = x.appliesTo === 'all' ? food + alcohol : x.appliesTo === 'alcohol' ? alcohol : food
    return { ...x, base, collected: round2((base * x.rate) / 100) }
  })
  const collected = sum(rows, (r) => r.collected)
  const pay = Object.entries(cur.reduce<Record<string, number>>((acc, d) => (Object.entries(d.byPayment).forEach(([k, v]) => (acc[k] = (acc[k] ?? 0) + v)), acc), {})).sort((a, b) => b[1] - a[1])

  return (
    <div className="grid gap-3 sm:gap-4 xl:grid-cols-[1.3fr_1fr]">
      <Card pad={false} className="overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-4 sm:px-5">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold">Sales tax collected — {settings.salesTax?.mode === 'custom' ? 'your own taxes' : settings.salesTax?.mode === 'none' ? 'no sales tax charged' : prov.name}</h3>
            <p className="text-[13px] text-ink-2">GST/HST registration {settings.taxNumber} · for your CRA return</p>
          </div>
          <Button size="sm" onClick={() => downloadCsv('sales-tax-summary.csv', [['Tax', 'Rate %', 'Taxable sales', 'Collected'], ...rows.map((r) => [r.name, r.rate, round2(r.base), r.collected])])}>
            <DownloadSimple size={14} /> CSV
          </Button>
        </div>
        <table className="w-full">
          <thead>
            <tr>
              <th className={th}>Tax</th>
              <th className={`${th} text-right`}>Rate</th>
              <th className={`${th} text-right`}>Taxable sales</th>
              <th className={`${th} text-right`}>Tax collected</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className={tr}>
                <td className={`${td} font-semibold`}>
                  {r.name} {r.appliesTo !== 'all' && <Badge className="ml-1">{r.appliesTo} only</Badge>}
                </td>
                <td className={`${td} tnum text-right`}>{r.rate}%</td>
                <td className={`${td} tnum text-right`}>{money(r.base)}</td>
                <td className={`${td} tnum text-right font-semibold`}>{money(r.collected)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-line bg-surface-2/60 font-semibold">
              <td className={td} colSpan={3}>
                Total tax to remit
              </td>
              <td className={`${td} tnum text-right`}>{money(collected)}</td>
            </tr>
          </tfoot>
        </table>
        <div className="tnum grid grid-cols-3 divide-x divide-line border-t border-line text-center">
          {[
            ['Food & non-alcoholic', money0(food)],
            ['Alcohol', money0(alcohol)],
            ['Net sales', money0(food + alcohol)],
          ].map(([l, v]) => (
            <div key={l} className="px-2 py-3.5">
              <p className="text-base font-semibold sm:text-lg">{v}</p>
              <p className="text-xs text-ink-2">{l}</p>
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <CardTitle title="Payments by tender" sub="Totals including tax" />
        <BarList rows={pay.map(([label, value]) => ({ label, value }))} fmt={money0} showShare />
        <p className="mt-5 border-t border-line pt-4 text-xs text-ink-3">Card totals should match your processor's settlement report. Interac Debit carries flat per-transaction fees; credit cards carry percentage fees.</p>
      </Card>
    </div>
  )
}

function EndOfDay() {
  const orders = useStore((s) => s.orders)
  const menu = useStore((s) => s.menu)
  const settings = useStore((s) => s.settings)
  const toast = useStore((s) => s.toast)
  const day = useMemo(() => todaySales(orders, menu, taxCode(settings)), [orders, menu, settings])
  const [counted, setCounted] = useState('')
  const float = settings.cashFloat
  // cash payments are stored as collected (each one already rounded to 5¢), so this is the drawer to the cent
  const cashSales = round2(day.byPayment['Cash'] ?? 0)
  const expected = round2(float + cashSales)
  const diff = counted && Number.isFinite(Number(counted)) ? round2(Number(counted) - expected) : null
  const collected = round2(day.net + day.tax + day.tips)
  const tenders = round2(Object.values(day.byPayment).reduce((s, v) => s + v, 0))
  const open = orders.filter((o) => o.status === 'open').length
  const row = (l: string, v: string, strong = false) => (
    <div key={l} className={`flex justify-between gap-4 py-1.5 ${strong ? 'border-t border-line pt-2.5 text-base font-semibold' : 'text-ink-2'}`}>
      <span>{l}</span>
      <span className="tnum text-ink">{v}</span>
    </div>
  )
  return (
    <div className="grid gap-3 sm:gap-4 xl:grid-cols-3">
      <Card>
        <CardTitle title="Sales summary (Z-report)" sub={`${day.orders} paid cheques · ${day.guests} guests`} />
        <div className="text-sm">
          {row('Gross sales', money(day.net + day.discounts))}
          {row('Discounts & comps', `-${money(day.discounts)}`)}
          {row('Net sales', money(day.net), true)}
          {row('Sales tax collected', money(day.tax))}
          {row('Tips', money(day.tips))}
          {row('Total collected', money(collected), true)}
          {day.rounding !== 0 && row('Cash rounding', money(day.rounding))}
          {day.deposits > 0 && row('Part-payments on open cheques', money(day.deposits))}
          {(day.rounding !== 0 || day.deposits > 0) && row('Total in tenders', money(tenders), true)}
        </div>
        <div className="mt-3 sm:mt-4 text-sm">
          {row('Refunds', money(day.refunds))}
          {row('Voids', money(day.voids))}
        </div>
      </Card>
      <Card>
        <CardTitle title="Tender breakdown" sub="What should be in each settlement" />
        <BarList rows={Object.entries(day.byPayment).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }))} fmt={money} showShare />
      </Card>
      <Card>
        <CardTitle title="Cash drawer" sub="Count the till and reconcile" />
        <div className="text-sm">
          {row('Opening float', money(float))}
          {row('Cash taken (rounded to 5¢)', money(cashSales))}
          {row('Expected in drawer', money(expected), true)}
        </div>
        <label className="mt-3 sm:mt-4 block">
          <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Counted cash</span>
          <Input inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value.replace(/[^\d.]/g, ''))} placeholder={expected.toFixed(2)} className="tnum h-12 text-lg" />
        </label>
        {diff != null && (
          <p role="status" className={`mt-3 rounded-lg px-3 py-2.5 text-sm font-semibold ${diff === 0 ? 'bg-good-soft text-good' : Math.abs(diff) <= 2 ? 'bg-warn-soft text-warn' : 'bg-bad-soft text-bad'}`}>
            {diff === 0 ? 'Drawer balances exactly' : `Drawer is ${diff > 0 ? 'over' : 'short'} by ${money(Math.abs(diff))}`}
          </p>
        )}
        <div className="mt-3 sm:mt-4 flex gap-2">
          <Button
            className="flex-1"
            onClick={() =>
              downloadCsv('z-report.csv', [
                ['Net sales', day.net],
                ['Discounts', day.discounts],
                ['Sales tax', day.tax],
                ['Tips', day.tips],
                ['Refunds', day.refunds],
                ['Voids', day.voids],
                ['Cash rounding', day.rounding],
                ['Part-payments on open cheques', day.deposits],
                ...Object.entries(day.byPayment).map(([k, v]) => [k, round2(v)]),
              ])
            }
          >
            <DownloadSimple size={16} /> Export
          </Button>
          <Button variant="primary" className="flex-1" disabled={open > 0 || diff == null} onClick={() => toast('Day closed')}>
            <LockKey size={16} /> Close day
          </Button>
        </div>
        {open > 0 && <p className="mt-2 text-xs text-warn">{open} cheques are still open. Settle them before closing the day.</p>}
      </Card>
    </div>
  )
}
