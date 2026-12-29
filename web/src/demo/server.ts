/** Stands in for the Laravel server in the demo page, with the same addresses and answers. */
import images from 'virtual:demo-images'
import catalog from '../../../server/database/data/catalog.json'
import { expiryState, today } from '../lib/format'
import type { Assignment, Company, Me, Notice, Product, Status, Visit, Week } from '../lib/types'

export const productImage = (path: string) => images[path.split('/').pop()!] ?? ''
const photos = new Map<string, string>()
export const photo = (id: string) => photos.get(id) ?? ''

let n = 0
const companies: Company[] = catalog.map((c, i) => ({
  id: i + 1, code: c.code, name: c.name,
  categories: c.categories.map((k) => ({ id: ++n, name: k.name, products: k.products.map((p) => ({ id: ++n, code: p.code, name: p.name, packing: p.packing, image_path: p.image })) })),
}))
const products = new Map<number, Product>(companies.flatMap((c) => c.categories.flatMap((k) => k.products.map((p) => [p.id, p] as const))))
const me: Me = { id: 1, name: 'مندوب تجريبي', username: 'rep1', phone: null, role: 'rep', role_label: 'مندوب', manager: { id: 2, name: 'مشرف تجريبي', phone: null }, unread_notifications: 0 }
const supervisor = me.manager!
// Invented points around the city, only to show how the map works.
const places = [[32.8925, 13.18], [32.879, 13.172], [32.8655, 13.196], [32.8735, 13.226], [32.8885, 13.243], [32.861, 13.151], [null, null]].map(([latitude, longitude]) => ({ latitude: latitude ?? null, longitude: longitude ?? null }))
const stores = ['جهاد مول', 'مماش', 'مول طرابلس', 'سوق الكريمية', 'سوق الشاطئ', 'قرجي', 'سوق النخيل'].map((name, i) => ({ id: i + 1, name, market: 'طرابلس', contact_name: null, phone: null, ...places[i]! }))
const visits = new Map<string, Visit>()
const notices: Notice[] = []

const ago = (days: number) => { const d = new Date(); d.setDate(d.getDate() - days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const monthEnd = (ym: string) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${new Date(y!, m!, 0).getDate()}` }

function move(v: Visit, to: Status, user: { id: number; name: string }, note: string | null = null) {
  v.status_changes.push({ id: ++n, from_status: v.status, to_status: to, note, user: { id: user.id, name: user.name }, created_at: new Date().toISOString() })
  v.status = to
}
function blank(id: string, storeId: number, companyId: number): Visit {
  const c = companies.find((x) => x.id === companyId)!
  return { id, store_id: storeId, company_id: companyId, visited_on: today(), phone: null, status: 'draft', submitted_at: null, store: stores.find((s) => s.id === storeId)!, company: { id: c.id, code: c.code, name: c.name }, rep: { id: me.id, name: me.name }, supervisor, items: [], photos: [], status_changes: [] }
}

// Earlier visits, so "last visit", the history and the week have something to show.
for (const [i, store, days] of [[1, 1, 6], [2, 2, 9], [3, 3, 1], [4, 4, 1], [5, 5, 1], [6, 6, 2], [7, 7, 2]] as const) {
  const v = blank(`00000000-0000-4000-8000-00000000000${i}`, store, 1)
  v.visited_on = ago(days)
  v.items = companies[0]!.categories.flatMap((c) => c.products).map((p, k) => ({ product_id: p.id, product: p, is_available: k % 5 !== i, box_qty: k % 5 !== i ? 4 + ((k * 7) % 20) : null, carton_qty: null, expires_on: i > 2 && k % 23 === i ? monthEnd(ago(-20 * i).slice(0, 7)) : null, note: null }))
  v.submitted_at = v.visited_on
  move(v, 'submitted', me)
  move(v, 'approved', supervisor)
  visits.set(v.id, v)
}

/** Lets one person see what happens when the supervisor sends a report back. */
export function supervisorReturns(): string {
  const v = [...visits.values()].findLast((x) => x.status === 'submitted')
  if (!v) return 'أرسل تقريرًا أولًا، ثم اضغط هذا الزر لترى كيف يعود إليك مع السبب.'
  const note = 'صوّر الأصناف الناقصة وتأكد من الكميات.'
  move(v, 'returned', supervisor, note)
  notices.unshift({ id: String(++n), data: { message: `أُرجع إليك تقرير ${v.store.name}`, note, visit_id: v.id, status: 'returned' }, read_at: null, created_at: new Date().toISOString() })
  me.unread_notifications++
  return `عاد تقرير ${v.store.name}. ستجده في أول «زياراتي اليوم».`
}

function schedule(): Assignment[] {
  const month = today().slice(0, 7)
  return stores.map((store) => {
    const own = [...visits.values()].filter((v) => v.store_id === store.id)
    const sent = own.filter((v) => !['draft', 'returned'].includes(v.status)).reverse().sort((a, b) => b.visited_on.localeCompare(a.visited_on))
    const last = sent[0]
    return {
      assignment_id: store.id, store, company: { id: 1, code: companies[0]!.code, name: companies[0]!.name }, weekdays: [6, 0, 1, 2, 3, 4], due_today: true, monthly_target: 4,
      sent_this_month: own.filter((v) => v.submitted_at && v.visited_on.startsWith(month)).length,
      last_visit: last ? { id: last.id, visited_on: last.visited_on, items: last.items } : null,
      today: own.filter((v) => v.visited_on === today()).reverse().map(({ id, visited_on, status }) => ({ id, visited_on, status })),
    }
  })
}

function week(): Week {
  const from = ago((new Date().getDay() + 1) % 7)
  const sent = [...visits.values()].filter((v) => v.visited_on >= from && !['draft', 'returned'].includes(v.status)).reverse().sort((a, b) => b.visited_on.localeCompare(a.visited_on))
  const near = (i: Visit['items'][number]) => i.is_available && !!expiryState(i.expires_on?.slice(0, 7) ?? '')
  const seen = new Set<string>()
  const latest = sent.flatMap((v) => v.items.map((item) => ({ item, store: v.store }))).filter((r) => { const k = `${r.store.id}-${r.item.product_id}`; return !seen.has(k) && seen.add(k) })
  const missing = new Map<number, { product: Product; stores: string[] }>()
  for (const { item, store } of latest) if (!item.is_available) missing.set(item.product_id, { product: item.product, stores: [...(missing.get(item.product_id)?.stores ?? []), store.name] })
  const sum = (v: Visit, k: 'box_qty' | 'carton_qty') => v.items.reduce((t, i) => t + (i[k] ?? 0), 0)
  return {
    from,
    visits: sent.map((v) => ({ id: v.id, store_id: v.store_id, company_id: v.company_id, visited_on: v.visited_on, status: v.status, counted: v.items.length, missing: v.items.filter((i) => !i.is_available).length, near: v.items.filter(near).length, boxes: sum(v, 'box_qty'), cartons: sum(v, 'carton_qty') })),
    missing: [...missing.values()].sort((a, b) => b.stores.length - a.stores.length),
    near: latest.filter((r) => near(r.item)).map(({ item, store }) => ({ product: item.product, store: store.name, expires_on: item.expires_on!, box_qty: item.box_qty, carton_qty: item.carton_qty })).sort((a, b) => a.expires_on.localeCompare(b.expires_on)),
  }
}

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const refuse = (message: string, status: number) => reply({ message }, status)

export async function handle(method: string, url: string, body?: unknown): Promise<Response> {
  await new Promise((r) => setTimeout(r, 250))
  const { pathname, searchParams } = new URL(url, 'http://demo')
  const [, , a, id, b] = pathname.split('/')
  if (a === 'login' || a === 'me') return reply(me)
  if (a === 'schedule') return reply(schedule())
  if (a === 'week') return reply(week())
  if (a === 'products') return reply(companies)
  if (a === 'notifications') {
    if (method === 'POST') { me.unread_notifications = 0; notices.forEach((x) => { x.read_at ??= new Date().toISOString() }) }
    return reply(notices)
  }
  if (a === 'photos') { visits.forEach((v) => { v.photos = v.photos.filter((p) => p.id !== id) }); return new Response(null, { status: 204 }) }
  if (a === 'stores') {
    Object.assign(stores.find((s) => s.id === Number(id))!, body)
    return reply(body)
  }
  if (a !== 'visits') return new Response(null, { status: 204 })
  if (!id) {
    const store = searchParams.get('store_id')
    const status = searchParams.get('status')
    const data = [...visits.values()].filter((v) => (!store || v.store_id === Number(store)) && (!status || v.status === status)).reverse().sort((x, y) => y.visited_on.localeCompare(x.visited_on)).map((v) => ({ ...v, items_count: v.items.length }))
    return reply({ data })
  }
  let v = visits.get(id)
  if (method === 'PUT') {
    const d = body as { store_id: number; company_id: number; visited_on: string; phone: string | null; latitude?: number; longitude?: number; items: { product_id: number; is_available: boolean; box_qty: number | null; carton_qty: number | null; expires: string | null; note: string | null }[] }
    v ??= blank(id, d.store_id, d.company_id)
    if (v.status !== 'draft' && v.status !== 'returned') return refuse('أُرسل هذا التقرير ولا يمكن تعديله.', 409)
    v.visited_on = d.visited_on
    v.phone = d.phone
    if (d.latitude !== undefined) Object.assign(v, { latitude: d.latitude, longitude: d.longitude })
    v.items = d.items.map(({ expires, ...i }) => ({ ...i, expires_on: expires && monthEnd(expires), product: products.get(i.product_id)! }))
    visits.set(id, v)
  } else if (method === 'DELETE') {
    visits.delete(id)
    return new Response(null, { status: 204 })
  }
  if (!v) return refuse('غير موجود.', 404)
  if (b === 'photos') {
    const form = body as FormData
    const pid = String(form.get('id'))
    const src = await new Promise<string>((done) => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.readAsDataURL(form.get('photo') as Blob) })
    photos.set(pid, src)
    v.photos.push({ id: pid, product_id: Number(form.get('product_id')) })
  }
  if (b === 'reopen') {
    if (v.status !== 'submitted') return refuse('اعتمد المشرف هذا التقرير، فلا يمكن تعديله.', 409)
    move(v, 'draft', me)
  }
  if (b === 'submit' && v.status !== 'submitted') { v.submitted_at = new Date().toISOString(); move(v, 'submitted', me) }
  return reply(v)
}
