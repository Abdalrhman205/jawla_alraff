import { MapPin, MessageSquareText, Phone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Alert, Loading, Sheet, StatusChip, TopBar } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { getCache, setCache } from '../lib/db'
import { dateTime, expiryState, itemCount, longDate, statusFor, waitsFor } from '../lib/format'
import { distance, distanceText, located } from '../lib/geo'
import type { Me, Visit } from '../lib/types'
import { photoUrl } from '../lib/urls'
import { Group } from './Review'
import { Decide } from './supervisor/Decide'

/** A sent report. The rep only reads it; the supervisor decides on it from here. */
export default function Report({ me }: { me: Me }) {
  const supervisor = me.role === 'supervisor'
  const management = me.role !== 'rep'
  const { id } = useParams()
  const nav = useNavigate()
  const [visit, setVisit] = useState<Visit>()
  const [error, setError] = useState('')
  const [photo, setPhoto] = useState<Visit['photos'][number]>()
  const [round, setRound] = useState(0)
  useEffect(() => {
    let live = true
    void (async () => {
      const saved = await getCache<Visit>(`visit:${id}`)
      if (live && saved) setVisit(saved)
      try {
        const v = await api<Visit>('GET', `visits/${id}`)
        if (live) setVisit(v)
        await setCache(`visit:${id}`, v)
      } catch (e) {
        if (!live) return
        // The rep took it back to correct it, so it is not the supervisor's to read for now.
        if (supervisor && e instanceof ApiError && e.status === 404) setError('أعاد المندوب فتح هذا التقرير ليعدّله. سيصلك من جديد عندما يرسله.')
        else if (!saved) setError((e as Error).message)
      }
    })()
    return () => { live = false }
  }, [id, round, supervisor])
  if (error) return <><TopBar title="التقرير" back={management ? '/reports' : '/'} /><main className="p-4"><Alert>{error}</Alert></main></>
  if (!visit) return <Loading />

  const rows = visit.items.map((i) => ({ p: i.product, c: { available: i.is_available, box: String(i.box_qty ?? ''), carton: String(i.carton_qty ?? ''), expires: i.expires_on?.slice(0, 7) ?? '', note: i.note ?? '' } }))
  const available = rows.filter((r) => r.c.available)
  const near = available.filter((r) => expiryState(r.c.expires)).sort((a, b) => a.c.expires.localeCompare(b.c.expires))
  const far = visit.latitude != null && visit.longitude != null && located(visit.store) ? distance(visit.store, { latitude: visit.latitude, longitude: visit.longitude }) : undefined
  const comments = supervisor ? [] : visit.status_changes.filter((c) => c.note && (c.to_status === 'approved' || c.to_status === 'raised'))
  const nameOf = (p: Visit['photos'][number]) => visit.items.find((i) => i.product_id === p.product_id)?.product.name ?? 'الرف'
  return (
    <>
      <TopBar title={visit.store.name} sub={longDate(visit.visited_on)} back={management ? '/reports' : '/'} />
      <main className="mx-auto grid max-w-3xl gap-4 p-4 pb-28">
        {management && <section className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-line bg-white p-4">
          <p className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2"><b>{visit.rep.name}</b><StatusChip status={visit.status} /></span>{!supervisor && <span className="block text-sm">المشرف: {visit.supervisor.name}</span>}<span className="block text-sm text-muted">{visit.company.name} · {itemCount(rows.length)}، {available.length} متوفر، {rows.length - available.length} ناقص</span></p>
          {visit.rep.phone && <a href={`tel:${visit.rep.phone}`} className="flex min-h-11 items-center gap-2 font-bold text-link"><Phone className="size-5" />اتصل</a>}
          {far !== undefined && <p className={`flex w-full items-center gap-2 text-sm font-bold ${far > 300 ? 'text-warn' : 'text-ok'}`}><MapPin className="size-4 shrink-0" />{far > 300 ? `أُرسل بعيدًا عن المحل: ${distanceText(far)}` : `أُرسل من المحل أو قربه (${distanceText(far)})`}</p>}
          {far === undefined && <p className="flex w-full items-center gap-2 text-sm text-muted"><MapPin className="size-4 shrink-0" />{visit.latitude == null ? 'لم يُرفق الهاتف مكان الإرسال.' : 'أُرفق مكان الإرسال، لكن موقع المحل غير محفوظ للمقارنة.'}</p>}
          {comments.map((c) => <p key={c.id} className="flex w-full gap-2 rounded-xl bg-ground p-3 text-sm"><MessageSquareText className="mt-0.5 size-4 shrink-0 text-brand" /><span><b>{c.user.name}:</b> {c.note}</span></p>)}
        </section>}
        <section className={`rounded-2xl border border-line bg-white p-4 ${management ? 'order-last' : ''}`}>
          <div className="mb-3 flex items-center justify-between"><h2 className="font-extrabold">مسار التقرير</h2><StatusChip status={visit.status} /></div>
          <ol className="grid gap-3 border-s-2 border-line ps-4">
            {visit.status_changes.map((c) => <li key={c.id}><b className="block text-sm">{c.to_status === 'draft' ? 'أعاد المندوب فتحه للتعديل' : c.to_status === waitsFor[me.role] ? 'وصل إليك' : statusFor(c.to_status, me.role)}</b><span className="block text-sm text-muted">{c.user.name} · {dateTime(c.created_at)}</span>{c.note && <span className="block text-sm">{c.note}</span>}</li>)}
          </ol>
          {!management && visit.latitude != null && visit.longitude != null && <p className="mt-3 flex items-center gap-2 text-sm text-muted"><MapPin className="size-4 shrink-0" />{located(visit.store) ? `أُرسل على بعد ${distanceText(distance(visit.store, { latitude: visit.latitude, longitude: visit.longitude }))} من المحل` : 'أُرفق مكان الإرسال بالتقرير'}</p>}
          {!management && visit.status === 'returned' && <button type="button" onClick={() => nav('/')} className="mt-3 min-h-11 font-bold text-link">صحّحه من زياراتي اليوم</button>}
        </section>
        <Group title="صلاحية قريبة أو منتهية" rows={near} />
        <Group title="أصناف ناقصة" rows={rows.filter((r) => !r.c.available)} />
        <Group title="أصناف متوفرة" rows={available.filter((r) => !expiryState(r.c.expires))} />
        {visit.photos.length > 0 && <section><h2 className="mb-2 font-extrabold">الصور ({visit.photos.length})</h2><ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">{visit.photos.map((p) => <li key={p.id}><button type="button" onClick={() => setPhoto(p)} className="block w-full text-start"><img src={photoUrl(p.id)} alt={`صورة ${nameOf(p)}`} loading="lazy" className="aspect-square w-full rounded-xl object-cover" /><span className="block truncate text-xs text-muted">{nameOf(p)}</span></button></li>)}</ul></section>}
      </main>
      {photo && <Sheet title={nameOf(photo)} onClose={() => setPhoto(undefined)}><img src={photoUrl(photo.id)} alt="صورة الرف" className="max-h-[65vh] w-full rounded-xl object-contain" /></Sheet>}
      {management && visit.status === waitsFor[me.role] && <Decide key={visit.id} role={me.role} visit={visit} onStale={() => setRound((n) => n + 1)} />}
    </>
  )
}
