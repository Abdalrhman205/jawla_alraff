import { AlertTriangle } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ProductImage } from '../../components/ProductImage'
import { Alert, Chip, Empty, Loading, Sheet, TopBar } from '../../components/ui'
import { daysLeft, itemCount, matches, quantity, shortDate } from '../../lib/format'
import { useRemote } from '../../lib/remote'
import type { Expiring } from '../../lib/types'
import { photoUrl } from '../../lib/urls'
import { inputStyle } from './Reports'

/** Expired and soon to expire, nearest first, from the latest count of each shelf. */
export default function Expiry() {
  const nav = useNavigate()
  const { data, error } = useRemote<Expiring[]>('expiring')
  const [kind, setKind] = useState('')
  const [rep, setRep] = useState('')
  const [query, setQuery] = useState('')
  const [photo, setPhoto] = useState<{ id: string; title: string }>()
  const reps = [...new Map(data?.map((r) => [r.rep.id, r.rep.name]))]
  const rows = data?.filter((r) => (!kind || r.is_expired === (kind === 'expired')) && (!rep || r.rep.id === Number(rep)) && (!query.trim() || matches(`${r.product.name} ${r.product.packing ?? ''} ${r.store.name}`, query)))
  const expired = data?.filter((r) => r.is_expired).length ?? 0
  return (
    <>
      <TopBar title="الصلاحية القريبة" sub={data && `${expired} منتهٍ · ${data.length - expired} خلال 3 أشهر`} />
      <main className="mx-auto grid max-w-5xl gap-3 p-4 pb-28">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[2fr_1fr_1fr]">
          <input type="search" aria-label="بحث" placeholder="ابحث بالصنف أو المحل" value={query} onChange={(e) => setQuery(e.target.value)} className={`${inputStyle} max-sm:col-span-2`} />
          <select aria-label="الحالة" value={kind} onChange={(e) => setKind(e.target.value)} className={inputStyle}><option value="">المنتهي والقريب</option><option value="expired">المنتهي فقط</option><option value="near">القريب فقط</option></select>
          <select aria-label="المندوب" value={rep} onChange={(e) => setRep(e.target.value)} className={inputStyle}><option value="">كل المندوبين</option>{reps.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
        </div>
        {error && <Alert>{error}</Alert>}
        {!rows ? !error && <Loading /> : !rows.length ? <Empty>{data!.length ? 'لا توجد نتيجة بهذه التصفية.' : 'لا توجد أصناف منتهية أو تنتهي خلال 3 أشهر.'}</Empty> : <>
          <p className="text-sm text-muted">{itemCount(rows.length)}، الأقرب انتهاءً أولًا</p>
          <ul className="grid gap-2 md:grid-cols-2">
            {rows.map((r) => (
              <li key={`${r.visit_id}-${r.product.id}`} className={`flex items-start gap-3 rounded-2xl border border-s-4 bg-white p-3 ${r.is_expired ? 'border-line border-s-no' : 'border-line border-s-warn'}`}>
                <ProductImage product={r.product} className="size-16 shrink-0 rounded-xl" />
                <button type="button" onClick={() => nav(`/visit/${r.visit_id}`)} className="grid min-w-0 flex-1 gap-1 text-start">
                  <b className="leading-snug">{r.product.name} <span className="font-semibold text-muted">{r.product.packing}</span></b>
                  <span className="text-sm">{r.store.name} · {r.rep.name}</span>
                  <span className="text-sm text-muted">{quantity(r.box_qty, r.carton_qty) || 'بلا كمية'} · حُصر {shortDate(r.visited_on)}</span>
                  <span className="flex flex-wrap items-center gap-2"><Chip tone={r.is_expired ? 'no' : 'warn'} icon={<AlertTriangle />}>{daysLeft(r.expires_on.slice(0, 7))}</Chip><span className="tnum text-sm font-bold">{r.expires_on.slice(0, 7).split('-').reverse().join('/')}</span></span>
                </button>
                {r.photo_ids[0] ? <button type="button" onClick={() => setPhoto({ id: r.photo_ids[0]!, title: `${r.product.name}، ${r.store.name}` })} aria-label="عرض صورة الرف"><img src={photoUrl(r.photo_ids[0])} alt="" loading="lazy" className="size-16 rounded-xl object-cover" /></button> : <span className="grid size-16 shrink-0 place-items-center rounded-xl border border-dashed border-line text-center text-xs text-muted">بلا صورة</span>}
              </li>
            ))}
          </ul>
        </>}
      </main>
      {photo && <Sheet title={photo.title} onClose={() => setPhoto(undefined)}><img src={photoUrl(photo.id)} alt="صورة الرف" className="max-h-[65vh] w-full rounded-xl object-contain" /></Sheet>}
    </>
  )
}
