import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Check, LocateFixed, Route as RouteIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { DirectionsLink } from '../components/Directions'
import { Alert, Button, Empty, Loading, TopBar } from '../components/ui'
import { useSchedule } from '../lib/data'
import { distance, distanceText, located, myPosition, nearestFirst, routeUrls, type Point } from '../lib/geo'
import type { Assignment } from '../lib/types'

const demo = import.meta.env.MODE === 'demo'
const visited = (a: Assignment) => a.today.some((v) => v.status !== 'draft' && v.status !== 'returned')

export default function MapPage() {
  const nav = useNavigate()
  const schedule = useSchedule()
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map>(undefined)
  const pins = useRef<L.LayerGroup>(undefined)
  const [me, setMe] = useState<Point>()
  const [note, setNote] = useState('')
  const [noTiles, setNoTiles] = useState(demo)

  const { route, done, unknown } = useMemo(() => {
    // One pin for a store, even when the rep visits it for two companies.
    const due = (schedule ?? []).filter((a, i, all) => a.due_today && all.findIndex((b) => b.due_today && b.store.id === a.store.id) === i)
      .map((a) => ({ ...a, finished: (schedule ?? []).filter((b) => b.due_today && b.store.id === a.store.id).every(visited) }))
    const placed = due.flatMap((a) => (located(a.store) ? [{ a, latitude: a.store.latitude, longitude: a.store.longitude }] : []))
    return { route: nearestFirst(placed.filter((p) => !p.a.finished), me), done: placed.filter((p) => p.a.finished), unknown: due.filter((a) => !located(a.store)) }
  }, [schedule, me])
  const ready = !!schedule && route.length + done.length > 0

  useEffect(() => {
    if (!ready || !box.current) return
    const m = L.map(box.current, { zoomControl: false })
    L.control.zoom({ zoomInTitle: 'تقريب', zoomOutTitle: 'إبعاد' }).addTo(m)
    m.attributionControl.setPrefix(false)
    if (!demo) L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>' }).on('tileerror', () => setNoTiles(true)).on('tileload', () => setNoTiles(false)).addTo(m)
    pins.current = L.layerGroup().addTo(m)
    map.current = m
    return () => { m.remove(); map.current = undefined }
  }, [ready])

  useEffect(() => {
    const m = map.current
    if (!m || !pins.current) return
    pins.current.clearLayers()
    const pin = (p: Point, className: string, label: string, title: string, id: number) =>
      L.marker([p.latitude, p.longitude], { title, alt: title, icon: L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 40], html: `<span class="map-pin ${className}"><b>${label}</b></span>` }) })
        .on('click', () => nav(`/store/${id}`)).addTo(pins.current!)
    // The order only, not the roads: Google Maps gives those.
    L.polyline([...(me ? [me] : []), ...route].map((p) => [p.latitude, p.longitude] as [number, number]), { color: '#2b7cab', weight: 3, dashArray: '2 8' }).addTo(pins.current)
    done.forEach((p) => pin(p, 'done', '✓', `${p.a.store.name}، أُرسل`, p.a.assignment_id))
    route.forEach((p, i) => pin(p, '', String(i + 1), p.a.store.name, p.a.assignment_id))
    if (me) L.circleMarker([me.latitude, me.longitude], { radius: 8, color: '#fff', weight: 3, fillColor: '#1d5f88', fillOpacity: 1 }).addTo(pins.current)
    const all = [...done, ...route, ...(me ? [me] : [])]
    m.fitBounds(L.latLngBounds(all.map((p) => [p.latitude, p.longitude])), { padding: [44, 44], maxZoom: 16, animate: false })
  }, [route, done, me, nav, ready])

  if (!schedule) return <Loading />
  const parts = routeUrls(route)
  return (
    <>
      <TopBar title="خريطة اليوم" sub={route.length ? me ? `بقي ${route.length}، مرتبة من الأقرب إليك` : `بقي ${route.length}` : undefined} />
      <main className="mx-auto grid max-w-5xl gap-3 p-4 pb-28 lg:grid-cols-[1.4fr_1fr] lg:items-start">
        <div className="grid gap-2">
          {ready && <div ref={box} dir="ltr" className="z-0 h-[46dvh] min-h-72 rounded-2xl border border-line bg-[#dfeaf1] font-sans lg:h-[65dvh]" />}
          {noTiles && ready && <p className="text-sm text-muted">{demo ? 'مواقع تجريبية. في النظام الحقيقي تظهر الشوارع خلف الدبابيس.' : 'لم تظهر خلفية الخريطة، لكن ترتيب المحلات وروابط الطريق تعمل.'}</p>}
          {note && <Alert>{note}</Alert>}
          <Button onClick={() => myPosition().then((p) => { setMe(p); setNote('') }, (e: Error) => setNote(e.message))}><LocateFixed className="size-5" />رتّب من مكاني الآن</Button>
          {parts.map((url, i) => <a key={url} href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-accent px-4 font-bold text-ink"><RouteIcon className="size-5" />{parts.length === 1 ? 'افتح المسار في خرائط Google' : i * 4 + 1 === route.length ? `افتح المسار في خرائط Google: المحل ${route.length}` : `افتح المسار في خرائط Google: المحلات ${i * 4 + 1} إلى ${Math.min(i * 4 + 4, route.length)}`}</a>)}
        </div>
        <ol className="grid gap-2">
          {route.map((p, i) => <Stop key={p.a.assignment_id} a={p.a} mark={i + 1} far={me ? distance(me, p) : undefined} onOpen={() => nav(`/store/${p.a.assignment_id}`)} />)}
          {done.map((p) => <Stop key={p.a.assignment_id} a={p.a} mark={<Check className="size-5" />} finished onOpen={() => nav(`/store/${p.a.assignment_id}`)} />)}
          {unknown.length > 0 && <li className="pt-2 font-extrabold">محلات بلا موقع محفوظ</li>}
          {unknown.map((a) => <Stop key={a.assignment_id} a={a} mark="؟" finished={a.finished} onOpen={() => nav(`/store/${a.assignment_id}`)} />)}
        </ol>
        {!route.length && !done.length && !unknown.length && <Empty>لا توجد زيارات مجدولة اليوم.</Empty>}
      </main>
    </>
  )
}

const Stop = ({ a, mark, far, finished, onOpen }: { a: Assignment; mark: React.ReactNode; far?: number; finished?: boolean; onOpen: () => void }) => (
  <li className="flex items-center gap-2 rounded-2xl border border-line bg-white p-2 ps-3">
    <span className={`grid size-9 shrink-0 place-items-center rounded-full font-black ${finished ? 'bg-ok text-white' : 'bg-accent text-ink'}`}>{mark}</span>
    <button type="button" onClick={onOpen} className="min-h-12 min-w-0 flex-1 text-start"><b className="block truncate">{a.store.name}</b><span className="block truncate text-sm text-muted">{far === undefined ? a.store.market : `${distanceText(far)} من مكانك`}</span></button>
    <DirectionsLink store={a.store} />
  </li>
)
