import { Plus } from '@phosphor-icons/react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BarList, Bars, Stat, Trend } from '../components/charts'
import { SERIES } from '../components/series'
import { useNow } from '../lib/hooks'
import { Avatar, Badge, Button, Card, CardTitle, Page, PageHeader } from '../components/ui'
import { sum, todaySales } from '../lib/analytics'
import { dateKey, fmtDate, fmtDateLong, fmtMin, hourLabel, minsSince, money, money0, moneyCompact, parseKey, pct } from '../lib/format'
import { salaryPerDay, workedHours } from '../lib/payroll'
import { orderTotals, taxCode } from '../lib/tax'
import { useStore } from '../store'

export default function Dashboard() {
  const nav = useNavigate()
  const now = useNow()
  const orders = useStore((s) => s.orders)
  const menu = useStore((s) => s.menu)
  const history = useStore((s) => s.history)
  const tables = useStore((s) => s.tables)
  const attendance = useStore((s) => s.attendance)
  const employees = useStore((s) => s.employees)
  const inventory = useStore((s) => s.inventory)
  const settings = useStore((s) => s.settings)

  const today = useMemo(() => todaySales(orders, menu, taxCode(settings)), [orders, menu, settings])
  const d = new Date(now)
  const nowMin = d.getHours() * 60 + d.getMinutes()
  const todayKey = dateKey(d)

  const sameDow = history.filter((h) => parseKey(h.date).getDay() === d.getDay()).slice(-4)
  const goal = Math.round(sum(sameDow, (h) => h.net) / Math.max(1, sameDow.length) / 100) * 100
  const typicalCheque = sum(sameDow, (h) => h.net) / Math.max(1, sum(sameDow, (h) => h.orders))
  const avgCheque = today.orders ? today.net / today.orders : 0

  const onClock = attendance.filter((a) => a.date === todayKey && a.clockIn != null)
  const labour = sum(onClock, (a) => {
    const e = employees.find((x) => x.id === a.employeeId)
    if (!e) return 0
    return e.payType === 'salary' ? salaryPerDay(e, settings) : workedHours(a, settings, nowMin) * e.rate
  })
  const labourPct = today.net ? (labour / today.net) * 100 : 0

  const open = orders.filter((o) => o.status === 'open')
  const openValue = sum(open, (o) => orderTotals(o, taxCode(settings)).total)
  const tickets = open.filter((o) => ['new', 'preparing'].includes(o.kitchen))
  const avgTicket = tickets.length ? Math.round(sum(tickets, (o) => minsSince(o.sentAt ?? o.createdAt, now)) / tickets.length) : 0
  const occupied = tables.filter((t) => t.status === 'occupied').length
  const low = inventory.filter((i) => i.onHand <= i.par * 0.5).sort((a, b) => a.onHand / a.par - b.onHand / b.par)

  const firstHour = Math.max(0, today.byHour.findIndex((v) => v > 0))
  const hourly = today.byHour
    .map((v, h) => ({ hour: hourLabel(h), sales: Math.round(v), h }))
    .filter((x) => x.h >= firstHour && x.h <= Math.max(d.getHours(), firstHour))
  const trend = history.slice(-14).map((h) => ({ day: h.date, sales: Math.round(h.net) }))
  const tomorrow = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
  const tomorrowAvg = (() => {
    const s = history.filter((h) => parseKey(h.date).getDay() === tomorrow.getDay()).slice(-4)
    return sum(s, (h) => h.net) / Math.max(1, s.length)
  })()
  const top = today.topItems[0]
  const working = onClock.filter((a) => a.clockOut == null)
  const notes = [
    top && `${top.name} leads today with ${top.qty} sold (${money0(top.revenue)}).`,
    `${fmtDate(tomorrow, { weekday: 'long' })} usually brings in about ${money0(tomorrowAvg)}, going by the last four weeks.`,
    low[0] && `${low[0].name} is at ${low[0].onHand} ${low[0].unit} against a par of ${low[0].par} — reorder from ${low[0].supplier}.`,
    `Labour is ${pct(labourPct)} of net sales, ${labourPct <= settings.labourTargetPct ? 'inside' : 'above'} the ${settings.labourTargetPct}% target.`,
  ].filter(Boolean) as string[]
  const live = [
    { label: 'Tables occupied', value: `${occupied}/${tables.length}`, to: '/tables' },
    { label: 'Open cheques', value: money0(openValue), to: '/orders' },
    { label: 'Kitchen tickets', value: String(tickets.length), to: '/kitchen' },
    { label: 'Avg ticket time', value: `${avgTicket} min`, to: '/kitchen' },
  ]
  const more = 'text-[13px] font-medium text-brand hover:underline'

  return (
    <Page>
      <PageHeader title="Today" sub={`${fmtDateLong(now)} · ${settings.restaurantName}`}>
        <Button onClick={() => nav('/reports')}>Reports</Button>
        <Button variant="primary" onClick={() => nav('/pos')}>
          <Plus size={16} weight="bold" /> New order
        </Button>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat label="Net sales" value={money(today.net)} hint={`${Math.round((today.net / goal) * 100)}% of ${money0(goal)} goal`} />
        <Stat label="Orders" value={String(today.orders)} hint={`${open.length} open · ${money0(openValue)}`} />
        <Stat label="Average cheque" value={money(avgCheque)} delta={typicalCheque ? ((avgCheque - typicalCheque) / typicalCheque) * 100 : undefined} hint={`vs. usual ${fmtDate(now, { weekday: 'short' })}`} />
        <Stat label="Labour cost" value={pct(labourPct)} hint={`${money0(labour)} · ${working.length} on the clock`} />
      </div>

      <div className="mt-3 grid gap-3 sm:mt-4 sm:gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardTitle title="Sales by hour" sub="Net sales today, before tax and tips" />
          <Bars data={hourly} xKey="hour" series={[{ key: 'sales', name: 'Net sales', color: SERIES[0] }]} fmt={money0} axisFmt={moneyCompact} height={240} />
        </Card>

        <Card>
          <CardTitle title="Service right now" />
          <dl className="grid grid-cols-2 gap-x-4">
            {live.map((x) => (
              <Link key={x.label} to={x.to} className="group border-t border-line py-3">
                <dt className="text-xs text-ink-2 group-hover:text-ink">{x.label}</dt>
                <dd className="tnum mt-0.5 text-lg font-semibold">{x.value}</dd>
              </Link>
            ))}
          </dl>
          <div className="border-t border-line pt-3">
            <div className="mb-1.5 flex justify-between text-xs text-ink-2">
              <span>Daily goal</span>
              <span className="tnum font-medium text-ink">
                {money0(today.net)} of {money0(goal)}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, (today.net / goal) * 100)}%` }} />
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-3 grid gap-3 sm:mt-4 sm:gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardTitle title="Last 14 days" sub={`Net sales per day · ${money0(sum(trend, (x) => x.sales))} in total`} />
          <Trend area data={trend} xKey="day" series={[{ key: 'sales', name: 'Net sales', color: SERIES[0] }]} fmt={money0} axisFmt={moneyCompact} labelFmt={(l) => fmtDate(l, { weekday: 'short', month: 'short', day: 'numeric' })} xFmt={(l) => fmtDate(l)} height={220} />
        </Card>
        <Card>
          <CardTitle title="Worth knowing" sub="From today's sales, stock and labour" />
          <ul className="divide-y divide-line text-[13px] leading-snug text-ink">
            {notes.map((x) => (
              <li key={x} className="py-2.5 first:pt-0 last:pb-0">
                {x}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-3 grid gap-3 sm:mt-4 sm:gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardTitle title="Top sellers" sub="By revenue today" />
          <ol className="space-y-2.5">
            {today.topItems.slice(0, 6).map((it, i) => (
              <li key={it.name} className="flex items-baseline gap-2.5 text-[13px]">
                <span className="tnum w-3 text-ink-3">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{it.name}</span>
                <span className="tnum text-ink-2">{it.qty}</span>
                <span className="tnum w-14 text-right font-medium">{money0(it.revenue)}</span>
              </li>
            ))}
            {today.topItems.length === 0 && <li className="text-[13px] text-ink-2">No sales yet today.</li>}
          </ol>
        </Card>

        <Card>
          <CardTitle title="Sales by channel" sub="Share of net sales today" />
          <BarList
            showShare
            fmt={money0}
            rows={[
              { label: 'Dine-in', value: today.byType['dine-in'], color: SERIES[0] },
              { label: 'Takeout', value: today.byType.takeout, color: SERIES[1] },
              { label: 'Delivery apps', value: today.byType.delivery, color: SERIES[2] },
            ]}
          />
          <div className="mt-5 border-t border-line pt-4">
            <p className="mb-3 text-[13px] font-semibold">Payment methods</p>
            <BarList
              fmt={money0}
              color="var(--text-3)"
              rows={Object.entries(today.byPayment)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 4)
                .map(([label, value]) => ({ label, value }))}
            />
          </div>
        </Card>

        <Card>
          <CardTitle title="On the clock" sub={`${working.length} working now`} right={<Link to="/attendance" className={more}>All shifts</Link>} />
          <ul className="space-y-3">
            {working.slice(0, 6).map((a) => {
              const e = employees.find((x) => x.id === a.employeeId)
              if (!e) return null
              return (
                <li key={a.id} className="flex items-center gap-3">
                  <Avatar name={e.name} hue={e.hue} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{e.name}</span>
                    <span className="text-xs text-ink-2">
                      {e.role} · in at {fmtMin(a.clockIn)}
                    </span>
                  </span>
                  {a.status === 'late' && <Badge tone="warn">Late</Badge>}
                </li>
              )
            })}
            {working.length === 0 && <li className="text-[13px] text-ink-2">Nobody is clocked in right now.</li>}
          </ul>
        </Card>

        <Card>
          <CardTitle title="Stock alerts" sub="At or below half of par" right={<Link to="/inventory" className={more}>Inventory</Link>} />
          <ul className="space-y-2.5">
            {low.slice(0, 6).map((i) => (
              <li key={i.id} className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{i.name}</span>
                  <span className="tnum text-xs text-ink-2">
                    {i.onHand} of {i.par} {i.unit}
                  </span>
                </span>
                <Badge tone={i.onHand === 0 ? 'bad' : 'warn'}>{i.onHand === 0 ? 'Out' : 'Low'}</Badge>
              </li>
            ))}
            {low.length === 0 && <li className="text-[13px] text-ink-2">Everything is above half of par.</li>}
          </ul>
        </Card>
      </div>
    </Page>
  )
}
