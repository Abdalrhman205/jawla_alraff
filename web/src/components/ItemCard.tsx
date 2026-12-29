import { AlertTriangle, Camera, Check, Minus, NotebookPen, Plus, X } from 'lucide-react'
import { memo, useEffect, useRef, useState } from 'react'
import { daysLeft, digits, emptyCount, expiryState, quantity } from '../lib/format'
import type { Count, LastItem, Photo, Product } from '../lib/types'
import { photoUrl } from '../lib/urls'
import { ProductImage } from './ProductImage'
import { Button, Sheet } from './ui'

interface Props {
  product: Product
  /** One short row: the marks first, and the details only when asked for. */
  quick?: boolean
  count?: Count
  photos: Photo[]
  last?: LastItem
  onChange: (id: number, change: Partial<Count>) => void
  onPhoto: (id: number, file: File) => Promise<void>
  onRemovePhoto: (photo: Photo) => void
}

export const ItemCard = memo(function ItemCard({ product, quick, count = emptyCount, photos, last, onChange, onPhoto, onRemovePhoto }: Props) {
  const set = (change: Partial<Count>) => onChange(product.id, change)
  const [noting, setNoting] = useState(false)
  const [carton, setCarton] = useState(false)
  const [open, setOpen] = useState(false)
  const [zoom, setZoom] = useState(false)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const yes = count.available === true
  const no = count.available === false
  const state = yes ? expiryState(count.expires) : null
  const mark = (v: boolean) => { navigator.vibrate?.(10); set({ available: count.available === v ? null : v }) }

  const markButton = (v: boolean, on: boolean) => {
    const Icon = v ? Check : X
    const color = v ? (on ? 'border-ok bg-ok text-white' : 'border-line text-ok') : on ? 'border-no bg-no text-white' : 'border-line text-no'
    return <button type="button" aria-pressed={on} onClick={() => mark(v)} className={`flex items-center justify-center rounded-xl border-2 font-bold ${quick ? 'size-14 shrink-0 flex-col text-xs' : 'min-h-12 gap-2'} ${color}`}><Icon key={String(on)} strokeWidth={3} className={`size-5 ${on ? 'animate-pop' : ''}`} />{v ? 'متوفر' : 'ناقص'}</button>
  }

  return (
    <article className={`rounded-2xl border-2 bg-white ${quick ? 'p-2' : 'p-3'} ${yes ? 'border-ok/50' : no ? 'border-no/50' : 'border-line'}`}>
      <div className={`flex gap-2.5 ${quick ? 'items-center' : ''}`}>
        <button type="button" onClick={() => setZoom(true)} aria-label={`تكبير صورة ${product.name}`} className="shrink-0"><ProductImage product={product} className={`${quick ? 'size-14' : 'size-22'} rounded-xl border border-line`} /></button>
        <div className="min-w-0 flex-1">
          <h3 className={`leading-snug font-bold ${quick ? 'text-sm' : ''}`}>{product.name}</h3>
          {product.packing && <p className="text-sm font-semibold text-ink/80">{product.packing}</p>}
          {quick && yes && <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-11 text-start text-sm font-bold text-link">{quantity(count.box, count.carton) || 'الكمية والصلاحية'}</button>}
          {last && !(quick && yes) && <p className="mt-1 text-sm text-link">آخر زيارة: {last.is_available ? quantity(last.box_qty, last.carton_qty) || 'متوفر' : 'ناقص'}</p>}
        </div>
        {quick && <>{markButton(true, yes)}{markButton(false, no)}</>}
      </div>

      {!quick && <div className="mt-3 grid grid-cols-2 gap-2">{markButton(true, yes)}{markButton(false, no)}</div>}

      {(yes || no) && (!quick || open) && (
        <div className="mt-3 grid gap-3">
          {yes && <>
            <Stepper label="الكمية بالعلبة" value={count.box} onChange={(box) => set({ box })} />
            {carton || count.carton ? <Stepper label="بالكرتون" value={count.carton} onChange={(v) => set({ carton: v })} />
              : <button type="button" onClick={() => setCarton(true)} className="min-h-11 justify-self-start font-bold text-link">+ أضف كمية بالكرتون</button>}
            <Expiry value={count.expires} onChange={(expires) => set({ expires })} />
            {state && <p className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold ${state === 'expired' ? 'bg-no-soft text-no' : 'bg-warn-soft text-warn'}`}><AlertTriangle className="size-4 shrink-0" />{state === 'expired' ? 'منتهي الصلاحية' : `صلاحية قريبة: ${daysLeft(count.expires)}`}</p>}
          </>}
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => input.current?.click()} disabled={busy}><Camera className="size-5" />{busy ? 'جارٍ الحفظ' : photos.length ? 'صورة أخرى' : 'التقط صورة'}</Button>
            <Button onClick={() => setNoting(!noting)} aria-expanded={noting || !!count.note}><NotebookPen className="size-5" />ملاحظة</Button>
          </div>
          <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            setBusy(true)
            await onPhoto(product.id, file).finally(() => setBusy(false))
          }} />
          {photos.length > 0 && <ul className="flex flex-wrap gap-2">{photos.map((p) => <Shot key={p.id} photo={p} name={product.name} onRemove={() => onRemovePhoto(p)} />)}</ul>}
          {(noting || count.note) && <label className="grid gap-1 text-sm font-bold">ملاحظة أو طلبية مقترحة<textarea rows={2} maxLength={500} value={count.note} onChange={(e) => set({ note: e.target.value })} className="rounded-xl border border-line p-3 font-normal" /></label>}
        </div>
      )}
      {zoom && <Sheet title={product.name} onClose={() => setZoom(false)}><ProductImage product={product} className="h-72 w-full rounded-xl" /><p className="mt-3 text-center text-muted">{product.packing}</p></Sheet>}
    </article>
  )
})

function Stepper({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const step = (d: number) => onChange(String(Math.max(0, Math.min(99999, Number(value || 0) + d))))
  const b = 'grid size-12 place-items-center rounded-xl bg-brand/8 text-brand-deep active:bg-brand/20'
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="font-bold">{label}</span>
      <div className="flex items-center gap-1.5">
        <button type="button" className={b} onClick={() => step(-1)} aria-label={`إنقاص ${label}`}><Minus /></button>
        <input inputMode="numeric" aria-label={label} placeholder="0" value={value} onFocus={(e) => e.target.select()} onChange={(e) => onChange(digits(e.target.value))} className="tnum h-12 w-18 rounded-xl border border-line text-center text-xl font-extrabold" />
        <button type="button" className={b} onClick={() => step(1)} aria-label={`زيادة ${label}`}><Plus /></button>
      </div>
    </div>
  )
}

/** Two lists instead of a month picker, which many phones do not support. */
function Expiry({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [y = '', m = ''] = value.split('-')
  const now = new Date().getFullYear()
  const years = [...new Set([...Array.from({ length: 8 }, (_, i) => String(now - 1 + i)), ...(y ? [y] : [])])].sort()
  const join = (year: string, month: string) => onChange(year || month ? `${year}-${month}` : '')
  const s = 'h-12 rounded-xl border border-line bg-white px-2 font-bold'
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="font-bold">الصلاحية</span>
      <div className="flex gap-1.5">
        <select aria-label="شهر الصلاحية" value={m} onChange={(e) => join(y, e.target.value)} className={s}><option value="">الشهر</option>{Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((x) => <option key={x}>{x}</option>)}</select>
        <select aria-label="سنة الصلاحية" value={y} onChange={(e) => join(e.target.value, m)} className={s}><option value="">السنة</option>{years.map((x) => <option key={x}>{x}</option>)}</select>
      </div>
    </div>
  )
}

function usePhotoUrl(photo: Photo) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!photo.blob) return setUrl(photoUrl(photo.id))
    const u = URL.createObjectURL(photo.blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [photo.id])
  return url
}

function Shot({ photo, name, onRemove }: { photo: Photo; name: string; onRemove: () => void }) {
  const url = usePhotoUrl(photo)
  const [open, setOpen] = useState(false)
  return (
    <li>
      <button type="button" onClick={() => setOpen(true)} aria-label={`عرض الصورة الملتقطة لـ${name}`}>{url && <img src={url} alt="" className="size-18 rounded-xl object-cover" />}</button>
      {open && <Sheet title="الصورة الملتقطة" onClose={() => setOpen(false)}>
        <img src={url} alt={`صورة ${name} على الرف`} className="max-h-[60vh] w-full rounded-xl object-contain" />
        <Button look="danger" className="mt-3 w-full" onClick={() => { setOpen(false); onRemove() }}>حذف الصورة</Button>
      </Sheet>}
    </li>
  )
}
