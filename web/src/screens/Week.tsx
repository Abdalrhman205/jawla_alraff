import { AlertTriangle, CircleCheckBig, CircleDashed, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Alert, Chip, Empty, Loading, Stats, StatusChip, TopBar } from '../components/ui'
import { api } from '../lib/api'
import { useSchedule } from '../lib/data'
import { getCache, setCache } from '../lib/db'
import { itemCount, quantity, shortDate, storeCount, today } from '../lib/format'
import type { Week as WeekData } from '../lib/types'
import { Group } from './Review'

const names = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
const plus = (ymd: string, n: number) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y!, m! - 1, d! + n)).toISOString().slice(0, 10) }
const weekday = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay()

/** The working week from Saturday to Thursday: what is planned, what was sent and what it found. */
export default function Week() {
  const nav = useNavigate()
  const schedule = useSchedule()
  const [week, setWeek] = useState<WeekData>()
  const [error, setError] = useState('')
  const [day, setDay] = useState(today())
  useEffect(() => {
    let live = true
    void (async () => {
      const saved = await getCache<WeekData>('week')
      if (live && saved) setWeek(saved)
      try {
        const w = await api<WeekData>('GET', 'week')
        if (live) setWeek(w)
        await setCache('week', w)
      } catch (e) { if (live) setError((e as Error).message) }
    })()
    return () => { live = false }
  }, [])
  if (error && !week) return <><TopBar title="أسبوعي" /><main className="p-4"><Alert>{error}</Alert></main></>
  if (!week || !schedule) return <Loading />

  const key = (v: { store_id: number; company_id: number }) => `${v.store_id}-${v.company_id}`
  const days = Array.from({ length: 7 }, (_, i) => plus(week.from, i)).map((date) => {
    const visits = week.visits.filter((v) => v.visited_on === date)
    const sent = new Set(visits.map(key))
    const planned = schedule.filter((a) => a.weekdays.includes(weekday(date)))
    // A store visited outside its planned day still belongs to the day it was visited.
    const extra = schedule.filter((a) => !planned.includes(a) && sent.has(`${a.store.id}-${a.company.id}`))
    const stores = [...planned, ...extra]
    return { date, visits, stores, done: stores.filter((a) => sent.has(`${a.store.id}-${a.company.id}`)).length }
  }).filter((d) => weekday(d.date) !== 5 || d.stores.length)
  const open = days.find((d) => d.date === day) ?? days[0]!
  const near = week.near.map((r) => ({ p: r.product, where: r.store, c: { available: true, box: String(r.box_qty ?? ''), carton: String(r.carton_qty ?? ''), expires: r.expires_on.slice(0, 7), note: '' } }))

  return (
    <>
      <TopBar title="أسبوعي" sub={`من ${shortDate(week.from)} إلى ${shortDate(plus(week.from, 5))}`} tall />
      <Stats items={[
        { label: 'زيارات أُرسلت', value: week.visits.length, icon: <CircleCheckBig />, tone: 'text-ok' },
        { label: 'أصناف ناقصة', value: week.missing.length, icon: <X />, tone: 'text-no' },
        { label: 'صلاحية قريبة', value: week.near.length, icon: <AlertTriangle />, tone: 'text-warn' },
      ]} />
      <main className="mx-auto grid max-w-3xl gap-4 p-4 pb-28">
        {error && <Alert>{error}</Alert>}
        <div role="group" aria-label="أيام الأسبوع" className="grid auto-cols-fr grid-flow-col gap-1.5">
          {days.map((d) => {
            const on = d === open
            return (
              <button key={d.date} type="button" aria-pressed={on} onClick={() => setDay(d.date)} className={`relative flex h-24 min-w-0 flex-col items-center justify-between overflow-hidden rounded-2xl border-2 bg-white py-2 ${on ? 'border-brand' : 'border-line'}`}>
                <i aria-hidden="true" className="absolute inset-x-0 bottom-0 bg-brand/20 transition-[height] duration-500" style={{ height: `${d.stores.length ? (d.done / d.stores.length) * 100 : 0}%` }} />
                <b className="relative text-xs max-[360px]:text-[11px]">{names[weekday(d.date)]}</b>
                {d.date === today() && <span className="relative text-[11px] font-bold text-brand-deep">اليوم</span>}
                <span className="tnum relative text-sm font-extrabold">{d.done}/{d.stores.length}</span>
              </button>
            )
          })}
        </div>
        <section>
          <h2 className="mb-2 font-extrabold">{names[weekday(open.date)]} {shortDate(open.date)}</h2>
          {!open.stores.length ? <Empty>لا توجد محلات في هذا اليوم.</Empty> : (
            <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
              {open.stores.map((a) => {
                const v = open.visits.find((x) => x.store_id === a.store.id && x.company_id === a.company.id)
                return (
                  <li key={a.assignment_id}>
                    <button type="button" onClick={() => nav(v ? `/visit/${v.id}` : `/store/${a.assignment_id}`)} className="flex min-h-14 w-full items-center justify-between gap-3 p-3 text-start">
                      <span className="min-w-0"><b className="block truncate">{a.store.name}</b>{v && <span className="block text-sm text-muted">{[itemCount(v.counted), v.missing && `${v.missing} ناقص`, v.near && `${v.near} صلاحية قريبة`, quantity(v.boxes, v.cartons)].filter(Boolean).join(' · ')}</span>}</span>
                      {v ? <StatusChip status={v.status} /> : <Chip tone={open.date < today() ? 'warn' : 'brand'} icon={<CircleDashed />}>{open.date > today() ? 'قادم' : 'لم يُزر'}</Chip>}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
        <Group title="صلاحية قريبة أو منتهية هذا الأسبوع" rows={near} />
        <Group title="أصناف ناقصة هذا الأسبوع" rows={week.missing.map((r) => ({ p: r.product, where: `${storeCount(r.stores.length)}: ${r.stores.join('، ')}`, c: { available: false, box: '', carton: '', expires: '', note: '' } }))} />
      </main>
    </>
  )
}
