import { AlertTriangle, Bell, ChevronLeft, CircleCheckBig, CircleDashed, Footprints, Inbox, Package, Phone, Store as StoreIcon, Users } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { Alert, Chip, Empty, Loading, Stats, TopBar } from '../../components/ui'
import { clock, longDate, storeCount, today } from '../../lib/format'
import { useRemote } from '../../lib/remote'
import type { Expiring, Me, Overview as Data, Page, VisitRow } from '../../lib/types'
import { ReportRow } from './Reports'

/** The supervisor's day: what waits for a decision first, then how each rep is doing. */
export default function Overview({ me }: { me: Me }) {
  const nav = useNavigate()
  const { data, error } = useRemote<Data>('overview', 60_000)
  const { data: waiting } = useRemote<Page<VisitRow>>('visits?status=submitted', 60_000)
  const { data: expiring } = useRemote<Expiring[]>('expiring')
  if (!data) return error ? <main className="p-4"><Alert>{error}</Alert></main> : <Loading />
  const planned = data.reps.reduce((n, r) => n + r.planned, 0)
  const done = data.reps.reduce((n, r) => n + r.done, 0)
  return (
    <>
      <TopBar title={`أهلًا ${me.name}`} sub={longDate(today())} logo tall end={
        <button type="button" onClick={() => nav('/notices')} aria-label={`الإشعارات، ${me.unread_notifications} غير مقروءة`} className="relative grid size-11 place-items-center rounded-full hover:bg-white/10 lg:hidden"><Bell />{me.unread_notifications > 0 && <span className="tnum absolute top-0 left-0 grid min-w-5 place-items-center rounded-full bg-no px-1 text-[11px] font-bold">{me.unread_notifications}</span>}</button>
      } />
      <Stats items={[
        { label: 'بانتظار مراجعتك', value: data.waiting, icon: <Inbox />, tone: 'text-warn' },
        { label: 'محلات زيرت اليوم', value: `${done}/${planned}`, icon: <Footprints />, tone: 'text-ok' },
        { label: 'صلاحية قريبة', value: expiring?.length ?? '…', icon: <AlertTriangle />, tone: 'text-no' },
      ]} />
      <main className="mx-auto grid max-w-5xl grid-cols-1 gap-6 p-4 pb-28 lg:grid-cols-2 lg:items-start">
        {(error || data.unassigned_stores > 0) && <div className="grid gap-3 lg:col-span-2">
          {error && <Alert>{error}</Alert>}
          {data.unassigned_stores > 0 && <button type="button" onClick={() => nav('/stores?rep=none')} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-warn/30 bg-warn-soft p-4 text-start font-bold text-warn"><StoreIcon className="shrink-0" /><span className="flex-1">بلا مندوب: {storeCount(data.unassigned_stores)}. عيّن مندوبًا ليظهر المحل في جدوله.</span><ChevronLeft /></button>}
        </div>}
        <section>
          <div className="mb-2 flex min-h-11 items-center justify-between"><h2 className="text-lg font-extrabold">بانتظار مراجعتك</h2><Link to="/reports" className="grid min-h-11 place-items-center px-2 font-bold text-link">كل التقارير</Link></div>
          {!waiting ? <Loading /> : waiting.data.length ? <ul className="grid grid-cols-1 gap-2">{waiting.data.slice(0, 6).map((v) => <ReportRow key={v.id} v={v} />)}</ul> : <Empty>راجعت كل التقارير. يظهر الجديد هنا عند وصوله.</Empty>}
          {(waiting?.total ?? 0) > 6 && <Link to="/reports" className="mt-2 grid min-h-12 place-items-center rounded-xl border border-line bg-white font-bold text-link">عرض البقية ({waiting!.total - 6})</Link>}
        </section>
        <section>
          <h2 className="mb-2 flex min-h-11 items-center text-lg font-extrabold">المندوبون اليوم</h2>
          {!data.reps.length && <Empty>لا يوجد مندوبون في فريقك. أضف حساباتهم من «الحسابات».</Empty>}
          <ul className="grid grid-cols-1 gap-2">
            {data.reps.map((r) => (
              <li key={r.id} className="flex items-center gap-2 rounded-2xl border border-line bg-white p-2 ps-4">
                <button type="button" onClick={() => nav(`/reports?status=all&rep=${r.id}`)} className="min-w-0 flex-1 py-2 text-start">
                  <span className="flex items-center justify-between gap-2"><b className="truncate">{r.name}</b>
                    {!r.planned && !r.sent ? <Chip tone="brand" icon={<CircleDashed />}>لا محلات اليوم</Chip> : r.planned && r.done >= r.planned ? <Chip tone="ok" icon={<CircleCheckBig />}>أنهى محلاته</Chip> : r.sent ? <Chip tone="warn" icon={<Footprints />}>في الميدان</Chip> : <Chip tone="no" icon={<CircleDashed />}>لم يرسل بعد</Chip>}
                  </span>
                  <span aria-hidden="true" className="my-2 block h-2 overflow-hidden rounded-full bg-line"><i className="block h-full rounded-full bg-ok" style={{ width: `${r.planned ? (r.done / r.planned) * 100 : 0}%` }} /></span>
                  <span className="block text-sm text-muted">{r.planned ? `زار ${r.done} من ${r.planned}` : 'لا زيارات مقررة'}{r.last_sent_at && ` · آخر إرسال ${clock(r.last_sent_at)}`}</span>
                </button>
                {r.phone && <a href={`tel:${r.phone}`} aria-label={`اتصل بـ${r.name}`} className="grid size-12 shrink-0 place-items-center rounded-xl border border-line text-link"><Phone className="size-5" /></a>}
              </li>
            ))}
          </ul>
        </section>
        <Link to="/users" className="flex min-h-14 items-center gap-3 rounded-2xl border border-line bg-white p-4 font-bold lg:hidden"><Users className="text-brand" /><span className="flex-1">حسابات المندوبين</span><ChevronLeft /></Link>
        <Link to="/items" className="flex min-h-14 items-center gap-3 rounded-2xl border border-line bg-white p-4 font-bold lg:hidden"><Package className="text-brand" /><span className="flex-1">الأصناف وصورها</span><ChevronLeft /></Link>
      </main>
    </>
  )
}
