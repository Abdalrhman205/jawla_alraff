import { MapPin } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Alert, Loading, StatusChip, TopBar } from '../components/ui'
import { api } from '../lib/api'
import { getCache, setCache } from '../lib/db'
import { dateTime, expiryState, longDate, statusText } from '../lib/format'
import { distance, distanceText, located } from '../lib/geo'
import type { Visit } from '../lib/types'
import { photoUrl } from '../lib/urls'
import { Group } from './Review'

/** A sent report, read only. */
export default function Report() {
  const { id } = useParams()
  const nav = useNavigate()
  const [visit, setVisit] = useState<Visit>()
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    void (async () => {
      const saved = await getCache<Visit>(`visit:${id}`)
      if (live && saved) setVisit(saved)
      try {
        const v = await api<Visit>('GET', `visits/${id}`)
        if (live) setVisit(v)
        await setCache(`visit:${id}`, v)
      } catch (e) { if (live && !saved) setError((e as Error).message) }
    })()
    return () => { live = false }
  }, [id])
  if (error) return <><TopBar title="التقرير" back="/" /><main className="p-4"><Alert>{error}</Alert></main></>
  if (!visit) return <Loading />

  const rows = visit.items.map((i) => ({ p: i.product, c: { available: i.is_available, box: String(i.box_qty ?? ''), carton: String(i.carton_qty ?? ''), expires: i.expires_on?.slice(0, 7) ?? '', note: i.note ?? '' } }))
  const near = rows.filter((r) => r.c.available && expiryState(r.c.expires))
  return (
    <>
      <TopBar title={visit.store.name} sub={longDate(visit.visited_on)} back="/" />
      <main className="mx-auto grid max-w-2xl gap-4 p-4 pb-28">
        <section className="rounded-2xl border border-line bg-white p-4">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-extrabold">مسار التقرير</h2><StatusChip status={visit.status} /></div>
          <ol className="grid gap-3 border-s-2 border-line ps-4">
            {visit.status_changes.map((c) => <li key={c.id}><b className="block text-sm">{statusText[c.to_status]}</b><span className="block text-sm text-muted">{c.user.name} · {dateTime(c.created_at)}</span>{c.note && <span className="block text-sm">{c.note}</span>}</li>)}
          </ol>
          {visit.latitude != null && visit.longitude != null && <p className="mt-3 flex items-center gap-2 text-sm text-muted"><MapPin className="size-4 shrink-0" />{located(visit.store) ? `أُرسل على بعد ${distanceText(distance(visit.store, { latitude: visit.latitude, longitude: visit.longitude }))} من المحل` : 'أُرفق مكان الإرسال بالتقرير'}</p>}
          {visit.status === 'returned' && <button type="button" onClick={() => nav('/')} className="mt-3 min-h-11 font-bold text-link">صحّحه من زياراتي اليوم</button>}
        </section>
        <Group title="صلاحية قريبة أو منتهية" rows={near} />
        <Group title="أصناف ناقصة" rows={rows.filter((r) => !r.c.available)} />
        <Group title="أصناف متوفرة" rows={rows.filter((r) => r.c.available && !expiryState(r.c.expires))} />
        {visit.photos.length > 0 && <section><h2 className="mb-2 font-extrabold">الصور ({visit.photos.length})</h2><ul className="grid grid-cols-3 gap-2">{visit.photos.map((p) => <li key={p.id}><img src={photoUrl(p.id)} alt={`صورة ${visit.items.find((i) => i.product_id === p.product_id)?.product.name ?? 'الرف'}`} loading="lazy" className="aspect-square w-full rounded-xl object-cover" /></li>)}</ul></section>}
      </main>
    </>
  )
}
