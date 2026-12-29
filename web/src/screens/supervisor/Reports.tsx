import { Camera, X } from 'lucide-react'
import { useContext, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Alert, Button, Empty, Loading, RoleContext, StatusChip, TopBar } from '../../components/ui'
import { api } from '../../lib/api'
import { dateTime, itemCount, reportCount, shortDate } from '../../lib/format'
import { useRemote } from '../../lib/remote'
import type { Page, User, VisitRow } from '../../lib/types'

const tabsOf = {
  supervisor: [['submitted', 'بانتظارك'], ['returned', 'مُرجعة'], ['approved,raised,seen', 'معتمدة'], ['all', 'الكل']],
  manager: [['approved', 'بانتظارك'], ['raised,seen', 'رفعتها'], ['all', 'الكل']],
  general_manager: [['raised', 'بانتظارك'], ['seen', 'اطّلعت عليها'], ['submitted,returned,approved', 'لم تصلك بعد'], ['all', 'الكل']],
} as const
export const inputStyle = 'h-12 min-w-0 rounded-xl border border-line bg-white px-3 font-bold'

export default function Reports({ role }: { role: keyof typeof tabsOf }) {
  const tabs = tabsOf[role]
  const first = tabs[0][0]
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? first
  const rep = params.get('rep') ?? ''
  const supervisor = params.get('supervisor') ?? ''
  const store = params.get('store') ?? ''
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const set = (change: Record<string, string>) => setParams((p) => { Object.entries(change).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k))); return p }, { replace: true })
  const path = 'visits?' + new URLSearchParams({ ...(status !== 'all' && { status }), ...(rep && { rep_id: rep }), ...(supervisor && { supervisor_id: supervisor }), ...(store && { store_id: store }), ...(from && { from }), ...(to && { to }) })
  const users = useRemote<User[]>('users').data
  const supervisors = users?.filter((u) => u.role === 'supervisor')
  const reps = users?.filter((u) => u.role === 'rep' && (!supervisor || u.manager_id === Number(supervisor)))
  const { data, error } = useRemote<Page<VisitRow>>(path)
  const [more, setMore] = useState<{ path: string; rows: VisitRow[]; page: number }>({ path, rows: [], page: 1 })
  const [problem, setProblem] = useState('')
  useEffect(() => { setMore({ path, rows: [], page: 1 }) }, [path, data])
  const rows = [...(data?.data ?? []), ...(more.path === path ? more.rows : [])]
  return (
    <>
      <TopBar title="التقارير" sub={data && reportCount(data.total)} />
      <main className="mx-auto grid max-w-5xl grid-cols-1 gap-3 p-4 pb-28">
        <div role="group" aria-label="حالة التقرير" className="scroll-none flex gap-2 overflow-x-auto">
          {tabs.map(([value, text]) => <button key={value} type="button" aria-pressed={status === value} onClick={() => set({ status: value })} className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-bold ${status === value ? 'border-brand bg-brand text-white' : 'border-line bg-white'}`}>{text}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
          {role !== 'supervisor' && <label className="grid gap-1 text-sm font-bold max-sm:col-span-2">المشرف<select value={supervisor} onChange={(e) => set({ supervisor: e.target.value, rep: '' })} className={inputStyle}><option value="">كل المشرفين</option>{supervisors?.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>}
          <label className="grid gap-1 text-sm font-bold max-sm:col-span-2">المندوب<select value={rep} onChange={(e) => set({ rep: e.target.value })} className={inputStyle}><option value="">كل المندوبين</option>{reps?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          <label className="grid gap-1 text-sm font-bold">من تاريخ<input type="date" value={from} max={to || undefined} onChange={(e) => set({ from: e.target.value })} className={inputStyle} /></label>
          <label className="grid gap-1 text-sm font-bold">إلى تاريخ<input type="date" value={to} min={from || undefined} onChange={(e) => set({ to: e.target.value })} className={inputStyle} /></label>
        </div>
        {store && <button type="button" onClick={() => set({ store: '' })} className="flex min-h-11 items-center gap-2 justify-self-start rounded-full bg-brand/8 px-4 text-sm font-bold text-brand-deep">محل واحد: {rows[0]?.store.name ?? 'المحدد'}<X className="size-4" aria-label="إزالة" /></button>}
        {(error || problem) && <Alert>{error || problem}</Alert>}
        {!data ? !error && <Loading /> : !rows.length ? <Empty>{status === first && !rep && !supervisor && !store && !from && !to ? 'لا توجد تقارير بانتظارك.' : 'لا توجد تقارير بهذه التصفية.'}</Empty>
          : <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">{rows.map((v) => <ReportRow key={v.id} v={v} />)}</ul>}
        {data && more.page < data.last_page && <Button onClick={async () => {
          try {
            const next = await api<Page<VisitRow>>('GET', `${path}&page=${more.page + 1}`)
            setMore((m) => (m.path === path ? { path, rows: [...m.rows, ...next.data], page: m.page + 1 } : m))
            setProblem('')
          } catch (e) { setProblem((e as Error).message) }
        }}>عرض المزيد</Button>}
      </main>
    </>
  )
}

export function ReportRow({ v }: { v: VisitRow }) {
  const nav = useNavigate()
  const role = useContext(RoleContext)
  return (
    <li><button type="button" onClick={() => nav(`/visit/${v.id}`)} className="grid h-full w-full content-start gap-1.5 rounded-2xl border border-line bg-white p-4 text-start hover:border-brand">
      <span className="flex items-start justify-between gap-2"><b className="min-w-0 truncate text-lg leading-snug">{v.store.name}</b><StatusChip status={v.status} /></span>
      <span className="text-sm">{v.rep?.name}{role !== 'supervisor' && v.supervisor && `، فريق ${v.supervisor.name}`} · زيارة {shortDate(v.visited_on)}</span>
      <span className="flex flex-wrap items-center gap-x-3 text-sm text-muted">{itemCount(v.items_count)}
        {!!v.missing_count && <span className="flex items-center gap-1 font-bold text-no"><X className="size-4" />{v.missing_count} ناقص</span>}
        {!!v.photos_count && <span className="flex items-center gap-1"><Camera className="size-4" />{v.photos_count}</span>}
        {v.submitted_at && <span>أُرسل {dateTime(v.submitted_at)}</span>}</span>
    </button></li>
  )
}
