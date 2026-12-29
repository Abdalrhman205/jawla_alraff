import { AlertTriangle, Camera, Check, CircleCheckBig, LoaderCircle, Send, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { NextStore } from '../components/Directions'
import { ProductImage } from '../components/ProductImage'
import { Alert, Button, Chip, Empty, Loading, Stats, TopBar } from '../components/ui'
import { productsOf, useCatalog, useDraft, usePhotos, useSchedule } from '../lib/data'
import { daysLeft, expiryState, itemCount, longDate, quantity } from '../lib/format'
import { myPosition, type Point } from '../lib/geo'
import { send } from '../lib/sync'
import type { Count, Me, Product, Store } from '../lib/types'

export default function Review({ me }: { me: Me }) {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const draft = useDraft(id)
  const photos = usePhotos(id)
  const catalog = useCatalog()
  const schedule = useSchedule()
  const [problem, setProblem] = useState('')
  const [pressed, setPressed] = useState(false)
  const [busy, setBusy] = useState(false)
  const place = useRef<Store>(undefined)
  // Asked for while the rep reviews, so sending rarely has to wait for it. A report without a place is still accepted.
  const here = useRef<Promise<Point | undefined>>(undefined)
  useEffect(() => { here.current = myPosition().then((p) => (p.accuracy <= 200 ? p : undefined), () => undefined) }, [])
  if (draft) place.current = schedule?.find((a) => a.store.id === draft.storeId)?.store
  if (draft === undefined || !catalog || !schedule) return <Loading />

  // The draft leaves the phone only after the server confirms, so its absence means it arrived.
  if (pressed && !draft) return <Result icon={<CircleCheckBig className="size-20 animate-pop text-ok" />} title="تم إرسال التقرير إلى المشرف" text={`التقرير الآن عند ${me.manager?.name ?? 'المشرف'} للمراجعة، وسيصلك إشعار إن أرجعه إليك.`}><NextStore after={place.current} /></Result>
  if (draft && (busy || draft.submit)) return <Result icon={<LoaderCircle className="size-16 animate-spin text-brand" />} title="جارٍ الإرسال" text="لا تغلق الصفحة حتى يكتمل رفع الصور." />
  if (!draft) return <><TopBar title="المراجعة" back="/" /><main className="p-4"><Empty>لا توجد زيارة مفتوحة هنا. ما أرسلته تجده في سجل المحل.</Empty></main></>

  const company = catalog.find((c) => c.id === draft.companyId)
  const store = schedule.find((a) => a.store.id === draft.storeId)?.store
  const all = productsOf(company)
  const rows = all.flatMap((p) => { const c = draft.items[p.id]; return c && c.available !== null ? [{ p, c }] : [] })
  const available = rows.filter((r) => r.c.available)
  const no = rows.filter((r) => !r.c.available)
  // An item close to its date is listed there only, never a second time among the available ones.
  const yes = available.filter((r) => !expiryState(r.c.expires))
  const near = available.filter((r) => expiryState(r.c.expires)).sort((a, b) => a.c.expires.localeCompare(b.c.expires))
  const half = available.filter((r) => r.c.expires && !/^\d{4}-\d{2}$/.test(r.c.expires))
  const left = all.length - rows.length

  return (
    <>
      <TopBar title="المراجعة والإرسال" sub={`${store?.name ?? ''} · ${longDate(draft.visitedOn)}`} back={`/count/${id}`} tall />
      <Stats items={[
        { label: 'متوفر', value: yes.length, icon: <Check />, tone: 'text-ok' }, { label: 'ناقص', value: no.length, icon: <X />, tone: 'text-no' },
        { label: 'صلاحية قريبة', value: near.length, icon: <AlertTriangle />, tone: 'text-warn' }, { label: 'صور', value: photos?.length ?? 0, icon: <Camera /> },
      ]} />
      <main className="mx-auto grid max-w-2xl gap-4 p-4 pb-32">
        {(problem || draft.error) && <Alert>{problem || draft.error}</Alert>}
        {half.length > 0 && <Alert>أكمل الشهر والسنة في صلاحية: {half.map((r) => `${r.p.name} ${r.p.packing ?? ''}`.trim()).join('، ')}</Alert>}
        {left > 0 && <p className="flex items-start gap-2 rounded-xl bg-warn-soft p-3 text-sm font-semibold text-warn"><AlertTriangle className="mt-0.5 size-4 shrink-0" />لم يُحصر بعد: {itemCount(left)}. يمكنك الإرسال هكذا أو العودة للإكمال.</p>}
        <Group title="صلاحية قريبة أو منتهية" rows={near} />
        <Group title="أصناف ناقصة" rows={no} />
        <Group title="أصناف متوفرة" rows={yes} />
        <Button onClick={() => nav(`/count/${id}`)}>العودة للحصر</Button>
        <p className="text-center text-sm text-muted">يُرفق مكانك وقت الإرسال مع التقرير ليعرف المشرف أنك كنت في المحل.</p>
      </main>
      <footer className="fixed inset-x-0 bottom-0 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto max-w-2xl p-3"><Button look="accent" className="min-h-13 w-full text-lg" disabled={!rows.length || half.length > 0} onClick={async () => {
          setPressed(true)
          setBusy(true)
          setProblem('')
          const at = await Promise.race([here.current, new Promise<undefined>((r) => setTimeout(r, 2500))])
          setProblem((await send(id, at)) ?? '')
          setBusy(false)
        }}><Send className="size-5 -scale-x-100" />حفظ وإرسال إلى المشرف</Button></div>
      </footer>
    </>
  )
}

export function Group({ title, rows }: { title: string; rows: { p: Product; c: Count; where?: string }[] }) {
  if (!rows.length) return null
  return (
    <section>
      <h2 className="mb-2 font-extrabold">{title} <span className="tnum text-muted">({rows.length})</span></h2>
      <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
        {rows.map(({ p, c, where }) => {
          const s = c.available ? expiryState(c.expires) : null
          return (
            <li key={`${p.id}${where ?? ''}`} className="flex items-center gap-3 p-3">
              <ProductImage product={p} className="size-12 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1"><b className="block text-sm leading-snug">{p.name}</b><span className="block text-sm text-muted">{[p.packing, c.available && (quantity(c.box, c.carton) || 'بلا كمية')].filter(Boolean).join(' · ')}</span>{where && <span className="block text-sm">{where}</span>}{s && <span className={`block text-sm font-bold ${s === 'expired' ? 'text-no' : 'text-warn'}`}>{daysLeft(c.expires)}</span>}{c.note && <span className="block text-sm">{c.note}</span>}</div>
              {s && <Chip tone={s === 'expired' ? 'no' : 'warn'} icon={<AlertTriangle />}><span className="tnum">{s === 'expired' ? 'منتهٍ' : 'قريبة'} {c.expires.split('-').reverse().join('/')}</span></Chip>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Result({ icon, title, text, children }: { icon: React.ReactNode; title: string; text: string; children?: React.ReactNode }) {
  const nav = useNavigate()
  return <main className="mx-auto grid min-h-dvh max-w-md content-center justify-items-center gap-4 p-6 text-center" aria-live="polite">{icon}<h1 className="text-2xl font-black">{title}</h1><p className="text-muted">{text}</p>{children}<Button look={children ? 'line' : 'accent'} className="mt-2 w-full" onClick={() => nav('/', { replace: true })}>زياراتي اليوم</Button></main>
}
