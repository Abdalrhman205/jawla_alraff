import { LocateFixed, MapPinned, Navigation } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../lib/api'
import { useSchedule } from '../lib/data'
import { directionsUrl, distance, distanceText, located, myPosition, nearestFirst } from '../lib/geo'
import { sync } from '../lib/sync'
import type { Store } from '../lib/types'
import { Alert, Button, Sheet } from './ui'

const link = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-white px-3.5 font-bold text-link hover:border-brand'

export const DirectionsLink = ({ store, text }: { store: Store; text?: string }) => (
  <a href={directionsUrl(store)} target="_blank" rel="noreferrer" aria-label={text ? undefined : `الطريق إلى ${store.name} في خرائط Google`} className={link}><Navigation className="size-5" />{text}</a>
)

/** On the store page: the way there, or a first record of where the store is. */
export function StoreLocation({ store }: { store: Store }) {
  const [found, setFound] = useState<{ latitude: number; longitude: number; accuracy: number }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (work: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try { await work() } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  if (located(store)) return <DirectionsLink store={store} text="الطريق في خرائط Google" />
  const rough = !!found && found.accuracy > 100
  return (
    <section className="grid gap-3 rounded-2xl border border-line bg-white p-4">
      <p className="flex items-start gap-2 text-sm"><MapPinned className="size-5 shrink-0 text-brand" />موقع هذا المحل غير محفوظ. احفظه وأنت داخل المحل ليظهر على الخريطة.</p>
      {error && <Alert>{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button className="flex-1" disabled={busy} onClick={() => run(async () => setFound(await myPosition()))}><LocateFixed className="size-5" />{busy && !found ? 'جارٍ تحديد المكان' : 'احفظ موقع المحل'}</Button>
        <DirectionsLink store={store} text="ابحث عنه" />
      </div>
      {found && <Sheet title={`هل أنت الآن في ${store.name}؟`} onClose={() => setFound(undefined)}>
        <p className="mb-3">سيُحفظ مكانك الحالي موقعًا للمحل، بدقة {distanceText(found.accuracy)}. تعديله لاحقًا عند المشرف.</p>
        {rough && <Alert>الدقة ضعيفة. اقترب من الباب أو النافذة ثم أعد التحديد.</Alert>}
        {error && <Alert>{error}</Alert>}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button disabled={busy} onClick={() => run(async () => setFound(await myPosition()))}>أعد التحديد</Button>
          <Button look="accent" disabled={busy || rough} onClick={() => run(async () => { await api('PUT', `stores/${store.id}/location`, { latitude: found.latitude, longitude: found.longitude }); await sync(); setFound(undefined) })}>نعم، احفظ</Button>
        </div>
      </Sheet>}
    </section>
  )
}

/** After sending: the closest of today's stores that is still waiting. */
export function NextStore({ after }: { after?: Store }) {
  const nav = useNavigate()
  const waiting = (useSchedule() ?? []).filter((a) => a.due_today && a.store.id !== after?.id && !a.today.some((v) => v.status !== 'draft' && v.status !== 'returned'))
  const from = after && located(after) ? after : undefined
  const near = nearestFirst(waiting.map((a) => a.store).filter(located), from)[0]
  const next = (near && waiting.find((a) => a.store.id === near.id)) ?? waiting[0]
  if (!next) return <p className="font-bold text-ok">أكملت محلات اليوم.</p>
  return (
    <section className="grid w-full gap-3 rounded-2xl border border-line bg-white p-4 text-start">
      <div><p className="text-sm text-muted">المحل التالي</p><b className="text-lg">{next.store.name}</b>{from && near && <span className="text-sm text-muted"> على بعد {distanceText(distance(from, near))}</span>}</div>
      <div className="flex gap-2"><DirectionsLink store={next.store} text="الطريق" /><Button look="accent" className="flex-1" onClick={() => nav(`/store/${next.assignment_id}`)}>افتح المحل</Button></div>
    </section>
  )
}
