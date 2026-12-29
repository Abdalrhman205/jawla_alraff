import { AlertTriangle, Bell, CalendarClock, ChevronDown, ChevronLeft, CircleCheckBig, FileDown, FileSpreadsheet, FileText, Footprints, Inbox, LoaderCircle, Package, PackageX, Phone } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ProductImage } from '../../components/ProductImage'
import { Alert, Chip, Empty, Loading, Stats, TopBar } from '../../components/ui'
import { download } from '../../lib/api'
import { addMonths, longDate, monthName, percent, shortDate, storeCount, today, visitCount, waitsFor } from '../../lib/format'
import { useRemote } from '../../lib/remote'
import type { Company, Me, Month, Page, User, VisitRow } from '../../lib/types'
import { inputStyle, ReportRow } from '../supervisor/Reports'

const keys = ['month', 'supervisor_id', 'rep_id', 'company_id'] as const

/** What waits for a decision, then how the month is going: visits, shelves, and who is behind. */
export default function Dashboard({ me }: { me: Me }) {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const filters = Object.fromEntries(keys.flatMap((k) => (params.get(k) ? [[k, params.get(k)!]] : []))) as Partial<Record<(typeof keys)[number], string>>
  const query = new URLSearchParams(filters).toString()
  const set = (change: Record<string, string>) => setParams((p) => { Object.entries(change).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k))); return p }, { replace: true })
  const { data, error } = useRemote<Month>(`month${query && `?${query}`}`, 60_000)
  const { data: waiting } = useRemote<Page<VisitRow>>(`visits?status=${waitsFor[me.role]}`, 60_000)
  const { data: users } = useRemote<User[]>('users')
  const { data: companies } = useRemote<Company[]>('products')
  const thisMonth = today().slice(0, 7)
  const month = filters.month ?? thisMonth
  const supervisors = users?.filter((u) => u.role === 'supervisor')
  const reps = users?.filter((u) => u.role === 'rep' && (!filters.supervisor_id || u.manager_id === Number(filters.supervisor_id)))
  const reports = (change: Record<string, string>) => `/reports?${new URLSearchParams({ status: 'all', from: `${month}-01`, to: `${month}-${String(new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()).padStart(2, '0')}`, ...change })}`
  return (
    <>
      <TopBar title={`أهلًا ${me.name}`} sub={longDate(today())} logo tall end={
        <button type="button" onClick={() => nav('/notices')} aria-label={`الإشعارات، ${me.unread_notifications} غير مقروءة`} className="relative grid size-11 place-items-center rounded-full hover:bg-white/10 lg:hidden"><Bell />{me.unread_notifications > 0 && <span className="tnum absolute top-0 left-0 grid min-w-5 place-items-center rounded-full bg-no px-1 text-[11px] font-bold">{me.unread_notifications}</span>}</button>
      } />
      <Stats items={[
        { label: 'بانتظارك', value: data?.waiting ?? '…', note: data && 'تقرير', icon: <Inbox />, tone: 'text-warn' },
        { label: 'إنجاز الزيارات', value: data ? percent(data.visits.done, data.visits.required) : '…', note: data && `${data.visits.done} من ${data.visits.required}`, icon: <Footprints />, tone: 'text-ok' },
        { label: 'نسبة النواقص', value: data ? percent(data.shelf.missing, data.shelf.counted) : '…', note: data && `${data.shelf.missing} من ${data.shelf.counted}`, icon: <PackageX />, tone: 'text-no' },
      ]} />
      <main className="mx-auto grid max-w-5xl grid-cols-1 gap-6 p-4 pb-28 lg:grid-cols-2 lg:items-start">
        {error && <div className="lg:col-span-2"><Alert>{error}</Alert></div>}
        <section className="lg:col-span-2">
          <Head title="بانتظارك" to="/reports" link="كل التقارير" />
          {!waiting ? <Loading /> : waiting.data.length ? <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">{waiting.data.slice(0, 4).map((v) => <ReportRow key={v.id} v={v} />)}</ul>
            : <Empty>{me.role === 'manager' ? 'رفعت كل التقارير. يظهر الجديد هنا عندما يعتمده المشرف.' : 'اطّلعت على كل التقارير. يظهر الجديد هنا عندما يرفعه المدير.'}</Empty>}
          {(waiting?.total ?? 0) > 4 && <Link to="/reports" className="mt-2 grid min-h-12 place-items-center rounded-xl border border-line bg-white font-bold text-link">عرض البقية ({waiting!.total - 4})</Link>}
        </section>

        <section className="grid gap-3 border-t border-line pt-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-black">{monthName(month)}</h2><Export query={query} month={month} /></div>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <select aria-label="الشهر" value={month} onChange={(e) => set({ month: e.target.value === thisMonth ? '' : e.target.value })} className={inputStyle}>{Array.from({ length: 12 }, (_, i) => addMonths(thisMonth, -i)).map((m) => <option key={m} value={m}>{monthName(m)}</option>)}</select>
            <select aria-label="المشرف" value={filters.supervisor_id ?? ''} onChange={(e) => set({ supervisor_id: e.target.value, rep_id: '' })} className={inputStyle}><option value="">كل المشرفين</option>{supervisors?.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
            <select aria-label="المندوب" value={filters.rep_id ?? ''} onChange={(e) => set({ rep_id: e.target.value })} className={inputStyle}><option value="">كل المندوبين</option>{reps?.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
            <select aria-label="الشركة" value={filters.company_id ?? ''} onChange={(e) => set({ company_id: e.target.value })} className={inputStyle}><option value="">كل الشركات</option>{companies?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </div>
        </section>

        {!data ? !error && <div className="lg:col-span-2"><Loading /></div> : <>
          <div className="grid grid-cols-1 gap-6">
          <section className="rounded-2xl border border-line bg-white p-4">
            <h3 className="font-extrabold">الزيارات المرسلة كل يوم</h3>
            <Days days={data.days} />
          </section>

          <section className="rounded-2xl border border-line bg-white p-4">
            <h3 className="font-extrabold">المنجز من المطلوب</h3>
            <p className="mt-1 text-sm text-muted">{data.visits.done} من {visitCount(data.visits.required)}. الزيارة الزائدة لمحل لا تعوّض محلًا آخر.</p>
            {!data.teams.length && <p className="mt-3 text-muted">لا يوجد مندوبون بهذه التصفية.</p>}
            {data.teams.map((t) => (
              <div key={t.supervisor?.id ?? 0} className="mt-4">
                <p className="flex justify-between gap-2 border-b border-line pb-1 text-sm font-bold"><span>فريق {t.supervisor?.name ?? 'بلا مشرف'}</span><span className="tnum">{percent(t.done, t.required)}</span></p>
                <ul>{t.reps.map((r) => (
                  <li key={r.id} className="flex items-center gap-2">
                    <button type="button" onClick={() => nav(reports({ rep: String(r.id) }))} className="min-w-0 flex-1 py-2.5 text-start">
                      <span className="flex justify-between gap-2"><b className="truncate">{r.name}</b><span className="tnum shrink-0 text-sm">{r.required ? `${r.done} من ${r.required}` : 'بلا محلات'}</span></span>
                      <Bar part={r.done} all={r.required} />
                      <span className="block text-sm text-muted">{visitCount(r.sent)} مرسلة{month === thisMonth && (r.today.planned ? `، زار اليوم ${r.today.done} من ${r.today.planned}` : '، لا محلات مقررة اليوم')}</span>
                    </button>
                    {r.phone && <a href={`tel:${r.phone}`} aria-label={`اتصل بـ${r.name}`} className="grid size-12 shrink-0 place-items-center rounded-xl border border-line text-link"><Phone className="size-5" /></a>}
                  </li>
                ))}</ul>
              </div>
            ))}
          </section>

          </div>

          <div className="grid grid-cols-1 gap-6">
          <section className="rounded-2xl border border-line bg-white p-4">
            <h3 className="font-extrabold">الأصناف الأكثر نقصًا</h3>
            <p className="mt-1 text-sm text-muted">{me.role === 'manager' ? 'من آخر حصر لكل محل في التقارير المعتمدة.' : 'من آخر حصر لكل محل في التقارير المرسلة.'}</p>
            {!data.missing.length && <p className="mt-3 text-muted">{data.shelf.counted ? 'لا يوجد صنف ناقص.' : 'لا توجد تقارير في هذا الشهر بعد.'}</p>}
            <ol className="mt-2 grid grid-cols-1">{data.missing.map((m) => (
              <li key={m.product.id} className="flex items-center gap-3 py-1.5">
                <ProductImage product={m.product} className="size-12 shrink-0 rounded-lg" />
                <span className="min-w-0 flex-1"><span className="flex justify-between gap-2 text-sm"><b className="truncate">{m.product.name} <span className="font-semibold text-muted">{m.product.packing}</span></b></span>
                  <Bar part={m.missing} all={m.checked} missing />
                  <span className="block text-sm text-muted">ناقص في {m.missing} من {storeCount(m.checked)}</span></span>
              </li>
            ))}</ol>
          </section>

            <Link to="/expiry" className="flex min-h-14 items-center gap-3 rounded-2xl border border-line bg-white p-4"><CalendarClock className="shrink-0 text-warn" /><span className="flex-1"><b className="block">الصلاحية القريبة</b><span className="text-sm text-muted">{data.expiring ? `${data.expired} منتهٍ، ${data.expiring - data.expired} خلال 3 أشهر` : 'لا توجد أصناف منتهية أو قريبة'}</span></span><ChevronLeft /></Link>
            {me.role === 'general_manager' && <Link to="/items" className="flex min-h-14 items-center gap-3 rounded-2xl border border-line bg-white p-4 font-bold lg:hidden"><Package className="text-brand" /><span className="flex-1">الأصناف وصورها</span><ChevronLeft /></Link>}
            <section className="rounded-2xl border border-line bg-white p-4">
              <h3 className="font-extrabold">محلات لم تكمل زياراتها</h3>
              {!data.behind_count ? <p className="mt-3 flex items-center gap-2 font-bold text-ok"><CircleCheckBig className="size-5" />{data.visits.required ? 'كل المحلات أكملت زياراتها.' : 'لا توجد محلات مقررة.'}</p> : <>
                <p className="mt-1 text-sm text-muted">{storeCount(data.behind_count)}{data.behind_count > data.behind.length && `، هذه أبعدها عن المطلوب. البقية في ملف Excel`}</p>
                <ul className="mt-2 divide-y divide-line">{data.behind.map((s) => (
                  <li key={`${s.store.id}-${s.company.id}`}><button type="button" onClick={() => nav(reports({ store: String(s.store.id) }))} className="flex min-h-14 w-full items-center gap-2 py-2 text-start">
                    <span className="min-w-0 flex-1"><b className="block truncate">{s.store.name}</b><span className="block text-sm text-muted">{s.rep.name}، {s.last_visited_on ? `آخر زيارة ${shortDate(s.last_visited_on)}` : 'لم يُزر هذا الشهر'}</span></span>
                    {s.sent ? <span className="tnum shrink-0 text-sm font-bold">{s.sent} من {s.required}</span> : <Chip tone="no" icon={<AlertTriangle />}>0 من {s.required}</Chip>}
                  </button></li>
                ))}</ul></>}
            </section>
          </div>
        </>}
      </main>
    </>
  )
}

const Head = ({ title, to, link }: { title: string; to: string; link: string }) => <div className="mb-2 flex min-h-11 items-center justify-between"><h2 className="text-lg font-extrabold">{title}</h2><Link to={to} className="grid min-h-11 place-items-center px-2 font-bold text-link">{link}</Link></div>
const Bar = ({ part, all, missing }: { part: number; all: number; missing?: boolean }) => <span aria-hidden="true" className="my-1.5 block h-2 overflow-hidden rounded-full bg-line"><i className={`block h-full rounded-full ${missing ? 'bg-no' : 'bg-brand'}`} style={{ width: `${all ? (part / all) * 100 : 0}%` }} /></span>

/** One bar a day, first day on the right. Pointing at a day, or touching it, reads it out above the bars. */
function Days({ days }: { days: Month['days'] }) {
  const [at, setAt] = useState<number>()
  const top = Math.max(...days.map((d) => d.sent), 1)
  const total = days.reduce((n, d) => n + d.sent, 0)
  const day = at === undefined ? undefined : days[at]
  const point = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    setAt(Math.max(0, Math.min(days.length - 1, Math.floor(((box.right - e.clientX) / box.width) * days.length))))
  }
  return (
    <>
      <p className="mt-1 text-sm text-muted">{day ? <><b className="text-ink">{visitCount(day.sent)}</b>، {longDate(day.date)}</> : total ? <>{visitCount(total)} في الشهر، وأكثرها في يوم واحد {top}</> : 'لا توجد زيارات مرسلة في هذا الشهر.'}</p>
      <div aria-hidden="true" onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(undefined)} className="mt-4 flex h-32 touch-pan-y items-end border-b border-line">
        {days.map((d, i) => <span key={d.date} className={`flex h-full flex-1 items-end px-px ${i === at ? 'bg-ground' : ''}`}><i className={`mx-auto block w-full max-w-4 rounded-t ${i === at ? 'bg-brand-deep' : 'bg-brand'}`} style={{ height: `${(d.sent / top) * 100}%` }} /></span>)}
      </div>
      <div aria-hidden="true" className="tnum flex text-xs text-muted">{days.map((d, i) => <span key={d.date} className="w-0 flex-1 overflow-visible text-center whitespace-nowrap">{i === 0 || (i + 1) % 5 === 0 ? i + 1 : ''}</span>)}</div>
      <details className="mt-2"><summary className="flex min-h-11 cursor-pointer items-center gap-1 text-sm font-bold text-link"><ChevronDown className="size-4" />الأرقام في جدول</summary>
        <table className="w-full text-sm"><thead><tr className="border-b border-line text-muted"><th className="py-1 text-start">اليوم</th><th className="text-end">الزيارات</th></tr></thead><tbody>{days.filter((d) => d.sent).map((d) => <tr key={d.date} className="border-b border-line"><td className="py-1">{longDate(d.date)}</td><td className="tnum text-end">{d.sent}</td></tr>)}</tbody></table>
      </details>
    </>
  )
}

function Export({ query, month }: { query: string; month: string }) {
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const save = async (type: 'xlsx' | 'pdf') => {
    setBusy(type)
    setError('')
    try { await download(`month.${type}${query && `?${query}`}`, `jawla-${month}.${type}`) } catch (e) { setError((e as Error).message) }
    setBusy('')
  }
  return (
    <>
      <div className="flex items-center gap-2"><FileDown aria-hidden="true" className="size-5 text-muted max-sm:hidden" />
        {([['xlsx', 'Excel', FileSpreadsheet], ['pdf', 'PDF', FileText]] as const).map(([type, text, Icon]) => <button key={type} type="button" disabled={!!busy} onClick={() => void save(type)} aria-label={`تنزيل ${text}`} className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 font-bold hover:border-brand disabled:opacity-60">{busy === type ? <LoaderCircle className="size-5 animate-spin" /> : <Icon className="size-5 text-brand" />}{text}</button>)}
      </div>
      {error && <div className="w-full"><Alert>{error}</Alert></div>}
    </>
  )
}
