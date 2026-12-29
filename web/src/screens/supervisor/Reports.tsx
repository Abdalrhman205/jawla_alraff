import { Camera, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Alert, Button, Empty, Loading, StatusChip, TopBar } from '../../components/ui'
import { api } from '../../lib/api'
import { dateTime, itemCount, reportCount, shortDate } from '../../lib/format'
import { useRemote } from '../../lib/remote'
import type { Overview, Page, VisitRow } from '../../lib/types'

const tabs = [['submitted', 'بانتظارك'], ['returned', 'مُرجعة'], ['approved,raised,seen', 'معتمدة'], ['all', 'الكل']] as const
export const inputStyle = 'h-12 min-w-0 rounded-xl border border-line bg-white px-3 font-bold'

export default function Reports() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? 'submitted'
  const rep = params.get('rep') ?? ''
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const set = (change: Record<string, string>) => setParams((p) => { Object.entries(change).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k))); return p }, { replace: true })
  const path = 'visits?' + new URLSearchParams({ ...(status !== 'all' && { status }), ...(rep && { rep_id: rep }), ...(from && { from }), ...(to && { to }) })
  const { data: team } = useRemote<Overview>('overview')
  const { data, error } = useRemote<Page<VisitRow>>(path)
  const [more, setMore] = useState<{ path: string; rows: VisitRow[]; page: number }>({ path, rows: [], page: 1 })
  const [problem, setProblem] = useState('')
  useEffect(() => { setMore({ path, rows: [], page: 1 }) }, [path, data])
  const rows = [...(data?.data ?? []), ...(more.path === path ? more.rows : [])]
  return (
    <>
      <TopBar title="التقارير" sub={data && reportCount(data.total)} />
      <main className="mx-auto grid max-w-5xl gap-3 p-4 pb-28">
        <div role="group" aria-label="حالة التقرير" className="scroll-none flex gap-2 overflow-x-auto">
          {tabs.map(([value, text]) => <button key={value} type="button" aria-pressed={status === value} onClick={() => set({ status: value })} className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-bold ${status === value ? 'border-brand bg-brand text-white' : 'border-line bg-white'}`}>{text}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <label className="grid gap-1 text-sm font-bold max-sm:col-span-2">المندوب<select value={rep} onChange={(e) => set({ rep: e.target.value })} className={inputStyle}><option value="">كل المندوبين</option>{team?.reps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          <label className="grid gap-1 text-sm font-bold">من تاريخ<input type="date" value={from} max={to || undefined} onChange={(e) => set({ from: e.target.value })} className={inputStyle} /></label>
          <label className="grid gap-1 text-sm font-bold">إلى تاريخ<input type="date" value={to} min={from || undefined} onChange={(e) => set({ to: e.target.value })} className={inputStyle} /></label>
        </div>
        {(error || problem) && <Alert>{error || problem}</Alert>}
        {!data ? !error && <Loading /> : !rows.length ? <Empty>{status === 'submitted' && !rep && !from && !to ? 'لا توجد تقارير بانتظارك.' : 'لا توجد تقارير بهذه التصفية.'}</Empty>
          : <ul className="grid gap-2 md:grid-cols-2">{rows.map((v) => <ReportRow key={v.id} v={v} />)}</ul>}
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
  return (
    <li><button type="button" onClick={() => nav(`/visit/${v.id}`)} className="grid h-full w-full content-start gap-1.5 rounded-2xl border border-line bg-white p-4 text-start hover:border-brand">
      <span className="flex items-start justify-between gap-2"><b className="min-w-0 truncate text-lg leading-snug">{v.store.name}</b><StatusChip status={v.status} role="supervisor" /></span>
      <span className="text-sm">{v.rep?.name} · زيارة {shortDate(v.visited_on)}</span>
      <span className="flex flex-wrap items-center gap-x-3 text-sm text-muted">{itemCount(v.items_count)}
        {!!v.missing_count && <span className="flex items-center gap-1 font-bold text-no"><X className="size-4" />{v.missing_count} ناقص</span>}
        {!!v.photos_count && <span className="flex items-center gap-1"><Camera className="size-4" />{v.photos_count}</span>}
        {v.submitted_at && <span>أُرسل {dateTime(v.submitted_at)}</span>}</span>
    </button></li>
  )
}
