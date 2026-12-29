import { ChevronLeft, CircleDashed, CircleCheckBig, Hourglass, LoaderCircle, MapPin, RotateCcw, Store as StoreIcon } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AgainSheet } from '../components/AgainSheet'
import { Alert, Button, Chip, Empty, Loading, StatusChip, Stats, TopBar } from '../components/ui'
import { counted, productsOf, startVisit, useCatalog, useDrafts, useOpenVisits, useSchedule } from '../lib/data'
import { longDate, shortDate, today } from '../lib/format'
import { openForEditing } from '../lib/sync'
import type { Assignment, Draft, Me } from '../lib/types'

export default function Home({ me }: { me: Me }) {
  const nav = useNavigate()
  const schedule = useSchedule()
  const catalog = useCatalog()
  const drafts = useDrafts(me.id)
  const open = useOpenVisits()
  const [all, setAll] = useState(false)
  const [error, setError] = useState('')
  const [again, setAgain] = useState<Assignment>()
  if (!schedule || !drafts) return schedule === null ? <Shell me={me}><Empty>جارٍ تحميل محلاتك. إن طال الانتظار فتأكد من الإنترنت.</Empty></Shell> : <Loading />

  const of = (a: Assignment) => drafts.filter((d) => d.storeId === a.store.id && d.companyId === a.company.id)
  // Only a report the server received counts as sent. A store nobody visited never does.
  const sent = (a: Assignment) => a.today.filter((v) => !['draft', 'returned'].includes(v.status))
  const due = schedule.filter((a) => a.due_today)
  const done = due.filter((a) => sent(a).length).length
  const total = (d: Draft) => productsOf(catalog?.find((c) => c.id === d.companyId)).length
  const storeName = (d: Draft) => schedule.find((a) => a.store.id === d.storeId)?.store.name ?? 'زيارة'

  const local = new Set(drafts.map((d) => d.id))
  const returned = [
    ...drafts.filter((d) => d.returnReason !== null && !d.submit).map((d) => ({ id: d.id, storeId: d.storeId, companyId: d.companyId, name: storeName(d), date: d.visitedOn, reason: d.returnReason })),
    ...(open ?? []).filter((v) => v.status === 'returned' && !local.has(v.id)).map((v) => ({ id: v.id, storeId: v.store_id, companyId: v.company_id, name: v.store.name, date: v.visited_on, reason: null })),
  ]
  const refused = drafts.filter((d) => d.error)
  const older = drafts.filter((d) => d.returnReason === null && !d.submit && d.visitedOn !== today() && !d.error && counted(d))

  const act = async (work: () => Promise<string>) => {
    try { nav(`/count/${await work()}`) } catch (e) { setError((e as Error).message) }
  }
  const resume = (id: string) => act(async () => { await openForEditing(id, me.id); return id })
  const list = all ? schedule : due

  return (
    <Shell me={me} stats={[{ label: 'محلات اليوم', value: due.length, icon: <StoreIcon /> }, { label: 'أُرسلت', value: done, icon: <CircleCheckBig />, tone: 'text-ok' }, { label: 'بقي', value: due.length - done, icon: <Hourglass />, tone: 'text-warn' }]}>
      {error && <Alert>{error}</Alert>}
      {returned.map((r) => (
        <button key={r.id} type="button" onClick={() => resume(r.id)} className="flex w-full items-center gap-3 rounded-2xl border border-no/30 bg-no-soft p-4 text-start text-no">
          <RotateCcw className="size-6 shrink-0" />
          <span className="min-w-0 flex-1"><b className="block">أرجع المشرف تقرير {r.name}</b><span className="block text-sm text-ink">{r.reason || `زيارة ${shortDate(r.date)}. افتحه لترى السبب.`}</span></span>
          <ChevronLeft className="shrink-0" />
        </button>
      ))}
      {refused.map((d) => <button key={d.id} type="button" onClick={() => nav(`/count/${d.id}`)} className="text-start"><Alert>لم تُرسل زيارة {storeName(d)}: {d.error} افتحها للتصحيح.</Alert></button>)}
      {older.map((d) => (
        <button key={d.id} type="button" onClick={() => nav(`/count/${d.id}`)} className="flex w-full items-center gap-3 rounded-2xl border border-warn/30 bg-warn-soft p-4 text-start text-warn">
          <CircleDashed className="size-6 shrink-0" />
          <span className="flex-1"><b className="block">زيارة لم تُرسل: {storeName(d)}</b><span className="text-sm text-ink">بدأت {longDate(d.visitedOn)}</span></span><ChevronLeft />
        </button>
      ))}
      <div className="flex items-center justify-between gap-3 pt-1">
        <h2 className="text-lg font-extrabold">{all ? 'كل محلاتي' : 'محلات اليوم'}</h2>
        <button type="button" onClick={() => setAll(!all)} className="min-h-11 px-2 font-bold text-link">{all ? 'محلات اليوم فقط' : `كل محلاتي (${schedule.length})`}</button>
      </div>
      {!list.length && <Empty>{schedule.length ? 'لا توجد زيارات مجدولة اليوم.' : 'لم يعيّن لك المشرف محلات بعد.'}</Empty>}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((a) => {
          const mine = of(a)
          const active = mine.find((d) => !d.submit && d.returnReason === null && d.visitedOn === today() && counted(d) > 0)
          const sending = mine.some((d) => d.submit)
          const remote = a.today.find((v) => v.status === 'draft' && !local.has(v.id) && open?.some((o) => o.id === v.id))
          const last = sent(a)[0]
          const back = returned.find((r) => r.storeId === a.store.id && r.companyId === a.company.id)
          return (
            <li key={a.assignment_id} className={`flex flex-col gap-3 rounded-2xl border bg-white p-4 ${last && !active && !back ? 'border-ok/50' : 'border-line'}`}>
              <button type="button" onClick={() => nav(`/store/${a.assignment_id}`)} className="flex items-start gap-2 text-start">
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-lg leading-snug">{a.store.name}</b>
                  <span className="flex items-center gap-1 text-sm text-muted"><MapPin className="size-3.5 shrink-0" />{a.store.market || 'بلا عنوان'} · {a.company.name}</span>
                </span>
                {sending ? <Chip tone="brand" icon={<LoaderCircle className="animate-spin" />}>جارٍ الإرسال</Chip>
                  : active ? <Chip tone="warn" icon={<CircleDashed />}>{active.sentBefore ? 'تعديل لم يُرسل' : 'قيد الحصر'}</Chip>
                  : back ? <StatusChip status="returned" />
                  : last ? <StatusChip status={last.status} /> : <Chip tone="brand" icon={<CircleDashed />}>لم يُزر</Chip>}
              </button>
              <Target done={a.sent_this_month} target={a.monthly_target} />
              <div className="flex gap-2">
              {active ? <Button look="accent" className="flex-1" onClick={() => nav(`/count/${active.id}`)}>أكمل الحصر ({counted(active)} من {total(active)})</Button>
                : remote ? <Button look="accent" className="flex-1" onClick={() => resume(remote.id)}>أكمل الحصر</Button>
                : back ? <Button look="accent" className="flex-1" onClick={() => resume(back.id)}>صحّح التقرير</Button>
                : <Button look={last ? 'line' : 'accent'} className="flex-1" onClick={() => (last ? setAgain(a) : act(() => startVisit(a, me)))}>{last ? 'زيارة أخرى' : 'ابدأ الزيارة'}</Button>}
                {last && !active && !back && !remote && <Button className="flex-1" onClick={() => nav(`/visit/${last.id}`)}>عرض التقرير</Button>}
              </div>
            </li>
          )
        })}
      </ul>
      {again && <AgainSheet a={again} me={me} onClose={() => setAgain(undefined)} />}
    </Shell>
  )
}

export function Target({ done, target }: { done: number; target: number }) {
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-sm"><span className="text-muted">زيارات هذا الشهر</span><b className="tnum">{done} من {target}</b></div>
      <div className="flex gap-1" aria-hidden="true">{Array.from({ length: Math.min(target, 12) }, (_, i) => <i key={i} className={`h-1.5 flex-1 rounded-full ${i < Math.round((done / target) * Math.min(target, 12)) ? 'bg-brand' : 'bg-line'}`} />)}</div>
    </div>
  )
}

function Shell({ me, stats, children }: { me: Me; stats?: Parameters<typeof Stats>[0]['items']; children: React.ReactNode }) {
  return (
    <>
      <TopBar title={`أهلًا ${me.name}`} sub={longDate(today())} logo tall={!!stats} />
      {stats && <Stats items={stats} />}
      <main className="mx-auto grid max-w-5xl gap-3 p-4 pb-28">{children}</main>
    </>
  )
}
