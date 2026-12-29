import { ListPlus, MapPinOff, Plus, UserRoundX } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Alert, Button, Chip, Empty, Loading, TopBar } from '../../components/ui'
import { daysText, matches, storeCount } from '../../lib/format'
import { located } from '../../lib/geo'
import { useRemote } from '../../lib/remote'
import type { ManagedStore, Overview } from '../../lib/types'
import { inputStyle } from './Reports'

export default function Stores() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const rep = params.get('rep') ?? ''
  const [query, setQuery] = useState('')
  const { data, error } = useRemote<ManagedStore[]>('stores')
  const { data: team } = useRemote<Overview>('overview')
  const rows = data?.filter((s) =>
    (rep === 'off' ? !s.is_active : s.is_active && (!rep || (rep === 'none' ? !s.assignments.length : s.assignments.some((a) => a.rep_id === Number(rep)))))
    && (!query.trim() || matches(`${s.name} ${s.market ?? ''}`, query)))
  return (
    <>
      <TopBar title="المحلات" sub={data && storeCount(data.filter((s) => s.is_active).length)} />
      <main className="mx-auto grid max-w-5xl gap-3 p-4 pb-28">
        <div className="grid grid-cols-2 gap-2 sm:max-w-md">
          <Button look="accent" onClick={() => nav('/stores/new')}><Plus className="size-5" />محل جديد</Button>
          <Button onClick={() => nav('/stores/list')}><ListPlus className="size-5" />عدة محلات</Button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input type="search" aria-label="بحث في المحلات" placeholder="ابحث باسم المحل أو السوق" value={query} onChange={(e) => setQuery(e.target.value)} className={inputStyle} />
          <select aria-label="المندوب" value={rep} onChange={(e) => setParams(e.target.value ? { rep: e.target.value } : {}, { replace: true })} className={inputStyle}><option value="">كل المحلات</option>{team?.reps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}<option value="none">بلا مندوب</option><option value="off">موقوفة</option></select>
        </div>
        {error && <Alert>{error}</Alert>}
        {!rows ? !error && <Loading /> : !rows.length ? <Empty>{data!.length ? 'لا يوجد محل بهذه التصفية.' : 'لم تضف محلات بعد. ابدأ بمحل واحد، أو الصق قائمة كاملة.'}</Empty> : (
          <ul className="grid gap-2 md:grid-cols-2">
            {rows.map((s) => (
              <li key={s.id}><button type="button" onClick={() => nav(`/stores/${s.id}`)} className="grid h-full w-full content-start gap-1 rounded-2xl border border-line bg-white p-4 text-start hover:border-brand">
                <b className="text-lg leading-snug">{s.name}</b>
                <span className="text-sm text-muted">{[s.market, s.contact_name].filter(Boolean).join(' · ') || 'بلا عنوان'}</span>
                {s.assignments.map((a) => <span key={a.id} className="text-sm"><b>{a.rep.name}</b> · {a.company.name} · {daysText(a.weekdays)}</span>)}
                {(!s.assignments.length || !located(s)) && <span className="mt-1 flex flex-wrap gap-2">
                  {!s.assignments.length && <Chip tone="no" icon={<UserRoundX />}>بلا مندوب</Chip>}
                  {!located(s) && <Chip tone="warn" icon={<MapPinOff />}>بلا موقع</Chip>}
                </span>}
              </button></li>
            ))}
          </ul>
        )}
      </main>
    </>
  )
}
