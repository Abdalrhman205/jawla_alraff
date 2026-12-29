import { ImageOff, ImageUp, Pencil, Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { ProductImage } from '../../components/ProductImage'
import { Alert, Button, Chip, Empty, Loading, Sheet, TopBar } from '../../components/ui'
import { api } from '../../lib/api'
import { itemCount, matches } from '../../lib/format'
import { useRemote } from '../../lib/remote'
import type { Company, Product } from '../../lib/types'
import { inputStyle } from './Reports'

interface Form { product?: Product; company_id: number; category_id: number | ''; name: string; packing: string; is_active: boolean; file?: File }

export default function Items() {
  const { data, error, reload } = useRemote<Company[]>('products')
  const [companyId, setCompanyId] = useState<number>()
  const [filter, setFilter] = useState('')
  const [query, setQuery] = useState('')
  const [form, setForm] = useState<Form>()
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  if (!data) return error ? <main className="p-4"><Alert>{error}</Alert></main> : <Loading />
  const company = data.find((c) => c.id === companyId) ?? data[0]
  if (!company) return <main className="p-4"><Empty>لا توجد شركات.</Empty></main>
  const all = company.categories.flatMap((c) => c.products)
  const pass = (p: Product) => (filter === 'none' ? !p.image_path : filter === 'check' ? !!p.image_needs_review : filter === 'off' ? p.is_active === false : true) && (!query.trim() || matches(`${p.name} ${p.packing ?? ''}`, query))
  const open = (p?: Product, category?: number) => { setProblem(''); setForm({ product: p, company_id: company.id, category_id: category ?? '', name: p?.name ?? '', packing: p?.packing ?? '', is_active: p?.is_active ?? true }) }
  const save = async (confirm = false) => {
    if (!form) return
    setBusy(true)
    setProblem('')
    try {
      const body = { category_id: form.category_id, name: form.name.trim(), packing: form.packing.trim() || null, is_active: form.is_active, ...(confirm && { image_needs_review: false }) }
      const saved = await api<Product>(form.product ? 'PUT' : 'POST', form.product ? `products/${form.product.id}` : 'products', form.product ? body : { ...body, company_id: form.company_id })
      // Kept in the form, so a failed picture can be sent again without adding the item twice.
      setForm({ ...form, product: saved })
      if (form.file) {
        const { default: compress } = await import('browser-image-compression')
        const small = await compress(form.file, { maxWidthOrHeight: 900, maxSizeMB: 0.3, fileType: 'image/jpeg', useWebWorker: false })
        const f = new FormData()
        f.append('image', small, 'item.jpg')
        await api('POST', `products/${saved.id}/image`, f)
      }
      await reload()
      setForm(undefined)
    } catch (e) { setProblem((e as Error).message) }
    setBusy(false)
  }
  const shown = company.categories.map((c) => ({ ...c, products: c.products.filter(pass) })).filter((c) => c.products.length)
  return (
    <>
      <TopBar title="الأصناف" sub={`${company.name}: ${itemCount(all.length)}`} />
      <main className="mx-auto grid max-w-5xl gap-3 p-4 pb-28">
        {error && <Alert>{error}</Alert>}
        <div className="flex flex-wrap gap-2">
          {data.map((c) => <button key={c.id} type="button" aria-pressed={c === company} onClick={() => setCompanyId(c.id)} className={`min-h-11 rounded-full border px-4 text-sm font-bold ${c === company ? 'border-brand bg-brand text-white' : 'border-line bg-white'}`}>{c.name}</button>)}
          <Button look="accent" className="ms-auto" onClick={() => open()}><Plus className="size-5" />صنف جديد</Button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input type="search" aria-label="بحث في الأصناف" placeholder="ابحث باسم الصنف" value={query} onChange={(e) => setQuery(e.target.value)} className={inputStyle} />
          <select aria-label="تصفية" value={filter} onChange={(e) => setFilter(e.target.value)} className={inputStyle}><option value="">كل الأصناف</option><option value="none">بلا صورة ({all.filter((p) => !p.image_path).length})</option><option value="check">صورة تحتاج تأكيدًا ({all.filter((p) => p.image_needs_review).length})</option><option value="off">موقوفة</option></select>
        </div>
        {!shown.length && <Empty>لا يوجد صنف بهذه التصفية.</Empty>}
        {shown.map((c) => (
          <section key={c.id}>
            <h2 className="my-2 font-extrabold">{c.name} <span className="tnum text-muted">({c.products.length})</span></h2>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{c.products.map((p) => (
              <li key={p.id}><button type="button" onClick={() => open(p, c.id)} className="flex h-full w-full items-center gap-3 rounded-2xl border border-line bg-white p-3 text-start hover:border-brand">
                <ProductImage product={p} className={`size-16 shrink-0 rounded-xl ${p.is_active === false ? 'opacity-40' : ''}`} />
                <span className="min-w-0 flex-1"><b className="block text-sm leading-snug">{p.name}</b><span className="block text-sm text-muted">{p.packing}</span>
                  {p.is_active === false ? <Chip tone="no" icon={<ImageOff />}>موقوف</Chip> : p.image_needs_review && <Chip tone="warn" icon={<ImageOff />}>أكّد الصورة</Chip>}</span>
                <Pencil className="size-4 shrink-0 text-muted" />
              </button></li>
            ))}</ul>
          </section>
        ))}
      </main>
      {form && <Sheet title={form.product ? 'تعديل الصنف' : `صنف جديد: ${company.name}`} onClose={() => setForm(undefined)}>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void save() }}>
          <div className="flex items-center gap-3">
            {form.product && <ProductImage key={form.product.image_path} product={form.product} className="size-24 shrink-0 rounded-xl border border-line" />}
            <div className="grid flex-1 gap-2">
              <Button onClick={() => file.current?.click()}><ImageUp className="size-5" />{form.file ? 'صورة جديدة مختارة' : form.product?.image_path ? 'تغيير الصورة' : 'إضافة صورة'}</Button>
              {form.product?.image_needs_review && !form.file && <Button className="text-ok" disabled={busy} onClick={() => save(true)}>الصورة صحيحة</Button>}
            </div>
            <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setForm({ ...form, file: f }) }} />
          </div>
          <label className="grid gap-1 text-sm font-bold">اسم الصنف<input required maxLength={255} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputStyle} /></label>
          <label className="grid gap-1 text-sm font-bold">الوزن أو التعبئة<input maxLength={255} value={form.packing} onChange={(e) => setForm({ ...form, packing: e.target.value })} className={inputStyle} /></label>
          <label className="grid gap-1 text-sm font-bold">القسم<select required value={form.category_id} onChange={(e) => setForm({ ...form, category_id: Number(e.target.value) || '' })} className={inputStyle}><option value="">اختر القسم</option>{data.find((c) => c.id === form.company_id)?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          {form.product && <label className="flex min-h-11 items-center gap-3 font-bold"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="size-6 accent-brand" />يظهر للمندوبين في الحصر</label>}
          {problem && <Alert>{problem}</Alert>}
          <Button type="submit" look="accent" disabled={busy}>{busy ? 'جارٍ الحفظ' : 'حفظ الصنف'}</Button>
        </form>
      </Sheet>}
    </>
  )
}
