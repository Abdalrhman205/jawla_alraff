import { ArrowLeft, CheckCheck, ChevronDown, Rows3, Search } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ItemCard } from '../components/ItemCard'
import { Alert, Button, Empty, Loading, Sheet, TopBar } from '../components/ui'
import { counted, useCatalog, useDraft, usePhotos, useSchedule } from '../lib/data'
import { db, uuid } from '../lib/db'
import { emptyCount, expiryState, itemCount, longDate, matches } from '../lib/format'
import { edit, sync, syncSoon } from '../lib/sync'
import type { Count as ItemCount, Me, Photo } from '../lib/types'

const none: Photo[] = []
const remembered = () => { try { return localStorage.getItem('quick') === '1' } catch { return false } }

export default function Count({ me }: { me: Me }) {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const draft = useDraft(id)
  const photos = usePhotos(id)
  const catalog = useCatalog()
  const schedule = useSchedule()
  const [cat, setCat] = useState(0)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [problem, setProblem] = useState('')
  const [asking, setAsking] = useState(false)
  const [quick, setQuick] = useState(remembered)
  const [filled, setFilled] = useState<number[]>([])

  const change = useCallback((pid: number, c: Partial<ItemCount>) => {
    void edit(id, (d) => {
      const next = { ...emptyCount, ...d.items[pid], ...c }
      d.items[pid] = next.available === false ? { ...next, box: '', carton: '', expires: '' } : next
    }).catch(() => setProblem('تعذّر حفظ التغيير. قد تكون ذاكرة الهاتف ممتلئة.'))
  }, [id])
  const addPhoto = useCallback(async (productId: number, file: File) => {
    try {
      const { default: compress } = await import('browser-image-compression')
      const blob = await compress(file, { maxWidthOrHeight: 1280, maxSizeMB: 0.4, fileType: 'image/jpeg', useWebWorker: false })
      await db.photos.add({ id: uuid(), visitId: id, productId, blob: new Blob([blob], { type: 'image/jpeg' }), uploaded: 0, removed: 0 })
      setProblem('')
      syncSoon()
    } catch { setProblem('تعذّر حفظ الصورة. أعد التقاطها، وتأكد من وجود مساحة على الهاتف.') }
  }, [id])
  const removePhoto = useCallback(async (p: Photo) => {
    if (p.uploaded) { await db.photos.update(p.id, { removed: 1 }); syncSoon() } else await db.photos.delete(p.id)
  }, [])

  const chips = useRef<HTMLDivElement>(null)
  useEffect(() => { chips.current?.children[cat]?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, [cat])

  const byProduct = useMemo(() => {
    const map = new Map<number, Photo[]>()
    photos?.forEach((p) => map.set(p.productId, [...(map.get(p.productId) ?? []), p]))
    return map
  }, [photos])

  if (draft === undefined || !catalog || !schedule) return <Loading />
  if (!draft || draft.submit) return <><TopBar title="الحصر" back="/" /><main className="p-4"><Empty>أُرسل هذا التقرير. تجده في سجل المحل.</Empty></main></>
  const a = schedule.find((x) => x.store.id === draft.storeId && x.company.id === draft.companyId)
  const company = catalog.find((c) => c.id === draft.companyId)
  if (!company) return <><TopBar title="الحصر" back="/" /><main className="p-4"><Empty>أصناف هذه الشركة لم تعد معيّنة لك. اتصل بمشرفك.</Empty></main></>

  const last = new Map(a?.last_visit && a.last_visit.id !== id ? a.last_visit.items.map((i) => [i.product_id, i]) : [])
  const total = company.categories.reduce((n, c) => n + c.products.length, 0)
  const doneIn = (i: number) => company.categories[i]!.products.filter((p) => (draft.items[p.id]?.available ?? null) !== null).length
  const done = counted(draft)
  const pass = (pid: number) => {
    const c = draft.items[pid]
    if (filter === 'todo') return (c?.available ?? null) === null
    if (filter === 'yes') return c?.available === true && !expiryState(c.expires)
    if (filter === 'no') return c?.available === false
    if (filter === 'near') return c?.available === true && !!expiryState(c.expires)
    return true
  }
  // One section at a time; searching or filtering looks through all of them.
  const wide = !!query.trim() || !!filter
  const items = (wide ? company.categories.flatMap((c) => c.products) : company.categories[cat]!.products)
    .filter((p) => pass(p.id) && (!query.trim() || matches(`${p.name} ${p.packing ?? ''}`, query)))
  const unmarked = wide ? [] : items.filter((p) => (draft.items[p.id]?.available ?? null) === null)
  /** For a shelf where nearly everything is there: mark the rest at once, then correct the few that are not. */
  const fill = () => {
    const ids = unmarked.map((p) => p.id)
    void edit(id, (d) => ids.forEach((pid) => { d.items[pid] = { ...emptyCount, ...d.items[pid], available: true } }))
    setFilled(ids)
  }
  const undo = () => {
    void edit(id, (d) => filled.forEach((pid) => { const c = d.items[pid]; if (c?.available && !c.box && !c.carton && !c.expires) d.items[pid] = { ...c, available: null } }))
    setFilled([])
  }
  const go = (i: number) => { setCat(i); setQuery(''); setFilter(''); setFilled([]); scrollTo(0, 0) }

  return (
    <>
      <div className="sticky top-0 z-20">
        <TopBar title={a?.store.name ?? 'الحصر'} sub={<span className="tnum">{done} من {itemCount(total)}</span>} back="/">
          <div role="progressbar" aria-label="تقدم الحصر" aria-valuenow={done} aria-valuemax={total} className="mt-3 h-2 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
        </TopBar>
        <nav aria-label="الأقسام" className="border-b border-line bg-white">
          <div ref={chips} className="scroll-none mx-auto flex max-w-5xl gap-2 overflow-x-auto px-4 py-2">
            {company.categories.map((c, i) => {
              const on = !wide && i === cat
              return <button key={c.id} type="button" aria-current={on || undefined} onClick={() => go(i)} className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-bold ${on ? 'bg-accent text-ink' : 'bg-ground text-ink'}`}>{c.name} <span className="tnum font-semibold opacity-75">{doneIn(i)}/{c.products.length}</span></button>
            })}
          </div>
        </nav>
      </div>
      <main className="mx-auto grid max-w-5xl gap-3 p-4 pb-32">
        {draft.returnReason !== null && <Alert>سبب الإرجاع: {draft.returnReason || 'لم يُذكر سبب.'}</Alert>}
        {!!draft.sentBefore && draft.returnReason === null && <p className="rounded-xl bg-white p-3 text-sm font-semibold text-brand-deep">أنت في زيارة اليوم نفسها، ولن تُحسب مرة ثانية. عدّل ثم أرسلها من جديد ليراها المشرف.</p>}
        {draft.error && <Alert>لم يقبل الخادم هذه الزيارة: {draft.error}</Alert>}
        {problem && <Alert>{problem}</Alert>}
        <details className="group rounded-2xl border border-line bg-white">
          <summary className="flex min-h-13 cursor-pointer list-none items-center justify-between px-4 font-bold">بيانات الزيارة · {longDate(draft.visitedOn)}<ChevronDown className="transition group-open:rotate-180" /></summary>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-line p-4 text-sm">
            {[['المندوب', me.name], ['السوق', [a?.store.name, a?.store.market].filter(Boolean).join('، ')], ['المشرف', me.manager?.name], ['الشركة', company.name]].map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="font-bold">{v || 'غير محدد'}</dd></div>)}
          </dl>
          <div className="grid grid-cols-2 gap-3 px-4 pb-4 text-sm">
            <label className="grid gap-1 font-bold">الهاتف<input type="tel" dir="ltr" maxLength={30} value={draft.phone} onChange={(e) => { const phone = e.target.value; void edit(id, (d) => { d.phone = phone }) }} className="h-12 min-w-0 rounded-xl border border-line px-3 text-right" /></label>
            <label className="grid gap-1 font-bold">تاريخ الزيارة<input type="date" value={draft.visitedOn} onChange={(e) => { const v = e.target.value; if (v) void edit(id, (d) => { d.visitedOn = v }) }} className="h-12 min-w-0 rounded-xl border border-line px-2" /></label>
          </div>
          {!draft.sentBefore && <div className="border-t border-line p-2"><Button className="w-full border-0 text-no" onClick={() => setAsking(true)}>حذف هذه الزيارة</Button></div>}
        </details>
        <div className="flex gap-2">
          <label className="relative min-w-0 flex-1"><Search className="absolute top-3.5 right-3 size-5 text-muted" /><input type="search" aria-label="بحث في الأصناف" placeholder="ابحث باسم الصنف أو وزنه" value={query} onChange={(e) => setQuery(e.target.value)} className="h-12 w-full rounded-xl border border-line bg-white pr-10 pl-3" /></label>
          <select aria-label="تصفية" value={filter} onChange={(e) => setFilter(e.target.value)} className="h-12 w-32 rounded-xl border border-line bg-white px-2 font-bold"><option value="">الكل</option><option value="todo">لم يُحصر</option><option value="yes">متوفر</option><option value="no">ناقص</option><option value="near">صلاحية قريبة</option></select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button aria-pressed={quick} className={`flex-1 px-3 text-sm whitespace-nowrap ${quick ? 'border-brand bg-brand/8' : ''}`} onClick={() => { setQuick(!quick); try { localStorage.setItem('quick', quick ? '0' : '1') } catch { /* The choice then lasts for this visit only. */ } }}><Rows3 className="size-5" />{quick ? 'العرض الكامل' : 'عرض سريع'}</Button>
          {filled.length > 0 ? <Button className="flex-1 px-3 text-sm whitespace-nowrap" onClick={undo}>تراجع عن {itemCount(filled.length)}</Button>
            : unmarked.length > 0 && <Button className="flex-1 px-3 text-sm whitespace-nowrap" onClick={fill}><CheckCheck className="size-5 text-ok" />الباقي متوفر ({unmarked.length})</Button>}
        </div>
        {filled.length > 0 && <p role="status" className="rounded-xl bg-ok-soft p-3 text-sm font-semibold text-ok">عُلّم الباقي متوفرًا. راجع الرف، وأدخل الكميات والصلاحية.</p>}
        <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
          {items.map((p) => <ItemCard key={p.id} quick={quick} product={p} count={draft.items[p.id]} photos={byProduct.get(p.id) ?? none} last={last.get(p.id)} onChange={change} onPhoto={addPhoto} onRemovePhoto={removePhoto} />)}
        </div>
        {!items.length && <Empty>لا يوجد صنف مطابق. غيّر البحث أو التصفية.</Empty>}
      </main>
      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-5xl gap-2 p-3">
          {!wide && cat < company.categories.length - 1 && <Button className="min-w-0 flex-1" onClick={() => go(cat + 1)}><span className="truncate">{company.categories[cat + 1]!.name}</span><ArrowLeft className="size-5 shrink-0" /></Button>}
          <Button look="accent" className="flex-1 whitespace-nowrap max-[360px]:px-2 max-[360px]:text-sm" disabled={!done} onClick={() => nav(`/review/${id}`)}>المراجعة والإرسال</Button>
        </div>
      </footer>
      {asking && <Sheet title="حذف هذه الزيارة؟" onClose={() => setAsking(false)}>
        <p className="mb-4">سيُحذف ما حصرته فيها ({itemCount(done)}) مع صورها، ولا يمكن استرجاعه.</p>
        <div className="grid grid-cols-2 gap-2"><Button onClick={() => setAsking(false)}>إبقاء</Button><Button look="danger" onClick={async () => { await db.drafts.update(id, { discard: 1, error: null }); void sync(); nav('/') }}>حذف الزيارة</Button></div>
      </Sheet>}
    </>
  )
}
