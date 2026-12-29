import { AlertTriangle, CircleCheckBig, CloudOff, Send } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ProductImage } from '../components/ProductImage'
import { Alert, Button, Chip, Empty, Loading, TopBar } from '../components/ui'
import { productsOf, useCatalog, useDraft, usePhotos, useSchedule } from '../lib/data'
import { db } from '../lib/db'
import { expiryState, itemCount, longDate, quantity } from '../lib/format'
import { sync, useSyncState } from '../lib/sync'
import type { Count, Me, Product } from '../lib/types'

export default function Review({ me }: { me: Me }) {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const draft = useDraft(id)
  const photos = usePhotos(id)
  const catalog = useCatalog()
  const schedule = useSchedule()
  const state = useSyncState()
  const [pressed, setPressed] = useState(false)
  if (draft === undefined || !catalog || !schedule) return <Loading />

  // The draft leaves the phone only after the server confirms, so its absence means it arrived.
  if (pressed && !draft) return <Result icon={<CircleCheckBig className="size-16 text-ok" />} title="وصل التقرير إلى المشرف" text={`يراجعه ${me.manager?.name ?? 'المشرف'}، وسيصلك إشعار إن أرجعه إليك.`} />
  if (draft?.submit) {
    return state === 'syncing' ? <Result icon={<Send className="size-16 text-navy" />} title="جارٍ الإرسال" text="لا تغلق التطبيق حتى يكتمل رفع الصور." />
      : state === 'auth' ? <Result icon={<CloudOff className="size-16 text-warn" />} title="التقرير محفوظ على هاتفك" text="انتهت الجلسة. سجّل الدخول من جديد ليُرسل التقرير." />
      : <Result icon={<CloudOff className="size-16 text-warn" />} title="التقرير محفوظ على هاتفك" text="سيُرسل تلقائيًا عند رجوع الإنترنت وفتح التطبيق. لا تحتاج إلى إعادة الحصر." />
  }
  if (!draft) return <><TopBar title="المراجعة" back="/" /><main className="p-4"><Empty>لا توجد زيارة مفتوحة هنا.</Empty></main></>

  const company = catalog.find((c) => c.id === draft.companyId)
  const store = schedule.find((a) => a.store.id === draft.storeId)?.store
  const all = productsOf(company)
  const rows = all.flatMap((p) => { const c = draft.items[p.id]; return c && c.available !== null ? [{ p, c }] : [] })
  const yes = rows.filter((r) => r.c.available)
  const no = rows.filter((r) => !r.c.available)
  const near = yes.filter((r) => expiryState(r.c.expires)).sort((a, b) => a.c.expires.localeCompare(b.c.expires))
  const half = yes.filter((r) => r.c.expires && !/^\d{4}-\d{2}$/.test(r.c.expires))
  const left = all.length - rows.length

  return (
    <>
      <TopBar title="المراجعة والإرسال" sub={`${store?.name ?? ''} · ${longDate(draft.visitedOn)}`} back={`/count/${id}`}>
        <dl className="mt-4 grid grid-cols-4 divide-x divide-white/15 rounded-2xl bg-white/8 py-3 text-center">
          {[['متوفر', yes.length], ['ناقص', no.length], ['صلاحية قريبة', near.length], ['صور', photos?.length ?? 0]].map(([k, v]) => <div key={k}><dd className="tnum text-2xl font-black">{v}</dd><dt className="text-xs text-white/75">{k}</dt></div>)}
        </dl>
      </TopBar>
      <main className="mx-auto grid max-w-2xl gap-4 p-4 pb-32">
        {draft.error && <Alert>{draft.error}</Alert>}
        {half.length > 0 && <Alert>أكمل الشهر والسنة في صلاحية: {half.map((r) => `${r.p.name} ${r.p.packing ?? ''}`.trim()).join('، ')}</Alert>}
        {left > 0 && <p className="flex items-start gap-2 rounded-xl bg-warn-soft p-3 text-sm font-semibold text-warn"><AlertTriangle className="mt-0.5 size-4 shrink-0" />لم يُحصر بعد: {itemCount(left)}. يمكنك الإرسال هكذا أو العودة للإكمال.</p>}
        <Group title="صلاحية قريبة أو منتهية" rows={near} />
        <Group title="أصناف ناقصة" rows={no} />
        <Group title="أصناف متوفرة" rows={yes} />
        <Button onClick={() => nav(`/count/${id}`)}>العودة للحصر</Button>
      </main>
      <footer className="fixed inset-x-0 bottom-0 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto max-w-2xl p-3"><Button look="gold" className="min-h-13 w-full text-lg" disabled={!rows.length || half.length > 0} onClick={async () => {
          setPressed(true)
          await db.drafts.update(id, { submit: 1, error: null })
          await sync()
        }}><Send className="size-5 -scale-x-100" />حفظ وإرسال إلى المشرف</Button></div>
      </footer>
    </>
  )
}

export function Group({ title, rows }: { title: string; rows: { p: Product; c: Count }[] }) {
  if (!rows.length) return null
  return (
    <section>
      <h2 className="mb-2 font-extrabold">{title} <span className="tnum text-muted">({rows.length})</span></h2>
      <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
        {rows.map(({ p, c }) => {
          const s = c.available ? expiryState(c.expires) : null
          return (
            <li key={p.id} className="flex items-center gap-3 p-3">
              <ProductImage product={p} className="size-12 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1"><b className="block text-sm leading-snug">{p.name}</b><span className="block text-sm text-muted">{[p.packing, c.available && (quantity(c.box, c.carton) || 'بلا كمية')].filter(Boolean).join(' · ')}</span>{c.note && <span className="block text-sm">{c.note}</span>}</div>
              {s && <Chip tone={s === 'expired' ? 'no' : 'warn'} icon={<AlertTriangle />}><span className="tnum">{s === 'expired' ? 'منتهٍ' : 'قريبة'} {c.expires.split('-').reverse().join('/')}</span></Chip>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Result({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  const nav = useNavigate()
  return <main className="mx-auto grid min-h-dvh max-w-md content-center justify-items-center gap-4 p-6 text-center" aria-live="polite">{icon}<h1 className="text-2xl font-black">{title}</h1><p className="text-muted">{text}</p><Button look="gold" className="mt-2 w-full" onClick={() => nav('/', { replace: true })}>زياراتي اليوم</Button></main>
}
