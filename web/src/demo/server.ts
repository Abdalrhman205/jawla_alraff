/** Stands in for the Laravel server in the demo page, with the same addresses and answers. */
import images from 'virtual:demo-images'
import catalog from '../../../server/database/data/catalog.json'
import { expiryState, today, waitsFor } from '../lib/format'
import { located } from '../lib/geo'
import type { Assignment, Company, Expiring, ManagedStore, Me, Month, Notice, Overview, Product, Role, Status, StoreAssignment, User, Visit, VisitRow, Week } from '../lib/types'

export const productImage = (path: string) => images[path.split('/').pop()!] ?? ''
const photos = new Map<string, string>()
export const photo = (id: string) => photos.get(id) ?? ''

let n = 0
const companies: Company[] = catalog.map((c, i) => ({
  id: i + 1, code: c.code, name: c.name,
  categories: c.categories.map((k) => ({ id: ++n, name: k.name, products: k.products.map((p) => ({ id: ++n, code: p.code, name: p.name, packing: p.packing, image_path: p.image, is_active: true, image_needs_review: !!(p as { image_needs_review?: boolean }).image_needs_review })) })),
}))
const products = new Map<number, Product>(companies.flatMap((c) => c.categories.flatMap((k) => k.products.map((p) => [p.id, p] as const))))
const account = (id: number, name: string, username: string, role: Me['role'], role_label: string, manager: Me['manager']): Me => ({ id, name, username, phone: null, role, role_label, manager, unread_notifications: 0 })
const supervisor = account(2, 'مشرف تجريبي', 'sup1', 'supervisor', 'مشرف', { id: 9, name: 'مدير تجريبي', phone: null })
const manager = account(9, 'مدير تجريبي', 'mgr1', 'manager', 'مدير', { id: 10, name: 'مدير عام تجريبي', phone: null })
const top = account(10, 'مدير عام تجريبي', 'gm1', 'general_manager', 'مدير عام', null)
const boss = { id: supervisor.id, name: supervisor.name, phone: null }
const reps = [account(1, 'مندوب تجريبي', 'rep1', 'rep', 'مندوب', boss), account(3, 'مندوب ثانٍ', 'rep2', 'rep', 'مندوب', boss), account(4, 'مندوب ثالث', 'rep3', 'rep', 'مندوب', boss)]
const accounts = [supervisor, ...reps, manager, top]
/** The same accounts as the general manager sees them. */
const users: User[] = accounts.map((a) => ({ id: a.id, name: a.name, username: a.username, phone: a.phone, role: a.role, role_label: a.role_label, manager_id: a.manager?.id ?? null, manager: a.manager, is_active: true }))
let me = reps[0]!
let told: (username: string) => void = () => {}
/** Lets the page around the app know who signed in. */
export const onLogin = (f: typeof told) => { told = f }

// Invented points around the city, only to show how the map works.
const places = [[32.8925, 13.18], [32.879, 13.172], [32.8655, 13.196], [32.8735, 13.226], [32.8885, 13.243], [32.861, 13.151], [null, null], [32.85, 13.21], [32.845, 13.19], [32.87, 13.26], [null, null], [32.9, 13.2]]
const hijaz = companies[0]!
const link = (id: number, rep: Me, company = hijaz, weekdays = [6, 0, 1, 2, 3, 4], monthly_target = 4): StoreAssignment => ({ id, rep_id: rep.id, company_id: company.id, weekdays, monthly_target, rep: { id: rep.id, name: rep.name }, company: { id: company.id, name: company.name } })
const stores: ManagedStore[] = ['جهاد مول', 'مماش', 'مول طرابلس', 'سوق الكريمية', 'سوق الشاطئ', 'قرجي', 'سوق النخيل', 'محل المثال 1', 'محل المثال 2', 'محل المثال 3', 'محل المثال 4', 'محل المثال 5'].map((name, i) => ({
  id: i + 1, name, market: 'طرابلس', contact_name: null, phone: null, is_active: true, latitude: places[i]![0] ?? null, longitude: places[i]![1] ?? null,
  assignments: i === 11 ? [] : [link(i + 1, reps[i < 7 ? 0 : i < 9 ? 1 : 2]!)],
}))
const visits = new Map<string, Visit>()
const notices = new Map<number, Notice[]>(accounts.map((a) => [a.id, []]))
function notify(to: number, message: string, note: string | null, v?: Visit) {
  notices.get(to)?.unshift({ id: String(++n), data: { message, note, visit_id: v?.id ?? null, status: v?.status ?? null }, read_at: null, created_at: new Date().toISOString() })
  const a = accounts.find((x) => x.id === to)
  if (a) a.unread_notifications++
}

const ago = (days: number) => { const d = new Date(); d.setDate(d.getDate() - days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const monthEnd = (ym: string) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${new Date(y!, m!, 0).getDate()}` }

function move(v: Visit, to: Status, user: { id: number; name: string }, note: string | null = null) {
  v.status_changes.push({ id: ++n, from_status: v.status, to_status: to, note, user: { id: user.id, name: user.name }, created_at: new Date().toISOString() })
  v.status = to
}
function blank(id: string, storeId: number, companyId: number, rep = me): Visit {
  const c = companies.find((x) => x.id === companyId)!
  return { id, store_id: storeId, company_id: companyId, visited_on: today(), phone: null, status: 'draft', submitted_at: null, store: stores.find((s) => s.id === storeId)!, company: { id: c.id, code: c.code, name: c.name }, rep: { id: rep.id, name: rep.name }, supervisor: boss, items: [], photos: [], status_changes: [] }
}

// Earlier visits, so "last visit", the history and the week have something to show.
for (const [i, store, days] of [[1, 1, 6], [2, 2, 9], [3, 3, 1], [4, 4, 1], [5, 5, 1], [6, 6, 2], [7, 7, 2], [8, 8, 0], [9, 10, 0]] as const) {
  const rep = reps.find((x) => x.id === stores[store - 1]!.assignments[0]!.rep_id)!
  const v = blank(`00000000-0000-4000-8000-00000000000${i}`, store, 1, rep)
  v.visited_on = ago(days)
  v.items = companies[0]!.categories.flatMap((c) => c.products).map((p, k) => ({ product_id: p.id, product: p, is_available: k % 5 !== i, box_qty: k % 5 !== i ? 4 + ((k * 7) % 20) : null, carton_qty: null, expires_on: i > 2 && k % 23 === i ? monthEnd(ago(-20 * i).slice(0, 7)) : null, note: null }))
  v.submitted_at = days ? `${v.visited_on}T11:00:00` : new Date(Date.now() - i * 9e5).toISOString()
  if (located(v.store)) Object.assign(v, { latitude: v.store.latitude + (i === 9 ? 0.012 : 0.0004), longitude: v.store.longitude })
  move(v, 'submitted', rep)
  if (days) move(v, 'approved', supervisor, i === 1 ? 'راجعت الكميات مع المندوب.' : null)
  if (i <= 2) move(v, 'raised', manager, i === 1 ? 'النقص يتكرر في هذا المحل.' : null)
  visits.set(v.id, v)
}

function schedule(): Assignment[] {
  const month = today().slice(0, 7)
  const mine = stores.filter((s) => s.is_active).flatMap((store) => store.assignments.filter((a) => a.rep_id === me.id).map((a) => ({ a, store })))
  return mine.map(({ a, store }) => {
    const own = [...visits.values()].filter((v) => v.store_id === store.id && v.company_id === a.company_id)
    const sent = own.filter((v) => !['draft', 'returned'].includes(v.status)).reverse().sort((a, b) => b.visited_on.localeCompare(a.visited_on))
    const last = sent[0]
    return {
      assignment_id: a.id, store, company: { ...a.company, code: '' }, weekdays: a.weekdays, due_today: a.weekdays.includes(new Date().getDay()) || a.weekdays.length === 6, monthly_target: a.monthly_target,
      sent_this_month: own.filter((v) => v.submitted_at && v.visited_on.startsWith(month)).length,
      last_visit: last ? { id: last.id, visited_on: last.visited_on, items: last.items } : null,
      today: own.filter((v) => v.visited_on === today()).reverse().map(({ id, visited_on, status }) => ({ id, visited_on, status })),
    }
  })
}

function week(): Week {
  const from = ago((new Date().getDay() + 1) % 7)
  const sent = [...visits.values()].filter((v) => v.rep.id === me.id && v.visited_on >= from && !['draft', 'returned'].includes(v.status)).reverse().sort((a, b) => b.visited_on.localeCompare(a.visited_on))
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

const isSent = (v: Visit) => !['draft', 'returned'].includes(v.status)
function overview(): Overview {
  return {
    waiting: [...visits.values()].filter((v) => v.status === 'submitted').length,
    unassigned_stores: stores.filter((s) => s.is_active && !s.assignments.length).length,
    reps: reps.map((r) => {
      const sent = [...visits.values()].filter((v) => v.rep.id === r.id && v.visited_on === today() && isSent(v))
      const planned = stores.filter((s) => s.is_active && s.assignments.some((a) => a.rep_id === r.id && (a.weekdays.length === 6 || a.weekdays.includes(new Date().getDay()))))
      return { id: r.id, name: r.name, phone: r.phone, planned: planned.length, done: planned.filter((s) => sent.some((v) => v.store_id === s.id)).length, sent: sent.length, last_sent_at: sent.map((v) => v.submitted_at!).sort().at(-1) ?? null }
    }),
  }
}
/** The manager reads only what the supervisor has approved. */
const readable = (v: Visit) => v.status !== 'draft' && (me.role !== 'manager' || ['approved', 'raised', 'seen'].includes(v.status))
function expiring(): Expiring[] {
  const seen = new Set<string>()
  return [...visits.values()].filter(readable).sort((a, b) => b.visited_on.localeCompare(a.visited_on) || (b.submitted_at ?? '').localeCompare(a.submitted_at ?? ''))
    .flatMap((v) => v.items.map((i) => ({ v, i }))).filter(({ v, i }) => { const k = `${v.store_id}-${i.product_id}`; return !seen.has(k) && seen.add(k) })
    .flatMap(({ v, i }) => {
      const state = i.is_available && i.expires_on ? expiryState(i.expires_on.slice(0, 7)) : null
      return state ? [{ product: i.product, store: v.store, rep: v.rep, visit_id: v.id, visited_on: v.visited_on, box_qty: i.box_qty, carton_qty: i.carton_qty, expires_on: i.expires_on!, is_expired: state === 'expired', photo_ids: v.photos.filter((p) => p.product_id === i.product_id).map((p) => p.id) }] : []
    }).sort((a, b) => a.expires_on.localeCompare(b.expires_on))
}
function month(q: URLSearchParams): Month {
  const ym = q.get('month') ?? today().slice(0, 7)
  const [sup, repId, companyId] = ['supervisor_id', 'rep_id', 'company_id'].map((k) => Number(q.get(k)) || 0)
  const team = reps.filter((r) => (!sup || sup === supervisor.id) && (!repId || r.id === repId))
  const all = [...visits.values()].filter((v) => v.submitted_at && v.visited_on.startsWith(ym) && (!companyId || v.company_id === companyId) && team.some((r) => r.id === v.rep.id))
  const targets = stores.filter((s) => s.is_active).flatMap((store) => store.assignments.filter((a) => team.some((r) => r.id === a.rep_id) && (!companyId || a.company_id === companyId)).map((a) => {
    const own = all.filter((v) => v.store_id === store.id && v.company_id === a.company_id)
    return { store, company: a.company, rep: a.rep, sent: own.length, required: a.monthly_target, last_visited_on: own.map((v) => v.visited_on).sort().at(-1) ?? null }
  })).sort((x, y) => y.required - y.sent - (x.required - x.sent))
  const sum = (rows: typeof targets) => ({ required: rows.reduce((t, r) => t + r.required, 0), done: rows.reduce((t, r) => t + Math.min(r.sent, r.required), 0) })
  const seen = new Set<string>()
  const shelf = all.filter((v) => readable(v) && v.status !== 'returned').sort((a, b) => b.visited_on.localeCompare(a.visited_on)).flatMap((v) => v.items.map((i) => ({ v, i }))).filter(({ v, i }) => { const k = `${v.store_id}-${i.product_id}`; return !seen.has(k) && seen.add(k) })
  const missing = new Map<number, Month['missing'][number]>()
  for (const { i } of shelf) { const m = missing.get(i.product_id) ?? { product: i.product, missing: 0, checked: 0 }; m.checked++; if (!i.is_available) m.missing++; missing.set(i.product_id, m) }
  const near = expiring().filter((e) => team.some((r) => r.id === e.rep.id))
  const day = overview().reps
  const behind = targets.filter((t) => t.sent < t.required)
  const last = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0).getDate()
  return {
    month: ym, visits: { ...sum(targets), sent: all.length }, waiting: [...visits.values()].filter((v) => v.status === waitsFor[me.role]).length,
    shelf: { counted: shelf.length, missing: shelf.filter(({ i }) => !i.is_available).length, near: near.length },
    days: Array.from({ length: last }, (_, i) => { const date = `${ym}-${String(i + 1).padStart(2, '0')}`; return { date, sent: all.filter((v) => v.visited_on === date).length } }),
    teams: team.length ? [{ supervisor: boss, ...sum(targets), sent: all.length, reps: team.map((r) => ({ id: r.id, name: r.name, phone: r.phone, ...sum(targets.filter((t) => t.rep.id === r.id)), sent: all.filter((v) => v.rep.id === r.id).length, today: day.find((d) => d.id === r.id)! })) }] : [],
    missing: [...missing.values()].filter((m) => m.missing).sort((a, b) => b.missing - a.missing).slice(0, 10),
    behind: behind.slice(0, 10), behind_count: behind.length, expiring: near.length, expired: near.filter((e) => e.is_expired).length,
  }
}
const labels: Record<Role, string> = { rep: 'مندوب', supervisor: 'مشرف', manager: 'مدير', general_manager: 'مدير عام' }
function saveUser(id: number, d: User): Response {
  if (users.some((u) => u.username === d.username && u.id !== id)) return refuse('اسم المستخدم مستعمل من قبل.', 422)
  if (users.some((u) => u.manager_id === id && u.is_active) && !d.is_active) return refuse('انقل فريق هذا الحساب إلى مسؤول آخر أولًا.', 422)
  const u = users.find((x) => x.id === id) ?? ({ id: ++n } as User)
  Object.assign(u, { name: d.name, username: d.username, phone: d.phone, role: d.role, role_label: labels[d.role], manager_id: d.manager_id, manager: users.find((x) => x.id === d.manager_id) ?? null, is_active: d.is_active })
  if (!users.includes(u)) users.push(u)
  return reply(u)
}
const row = (v: Visit): VisitRow => ({ ...v, items_count: v.items.length, photos_count: v.photos.length, missing_count: v.items.filter((i) => !i.is_available).length })
const readFile = (f: Blob) => new Promise<string>((done) => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.readAsDataURL(f) })

function assign(s: ManagedStore, d: { rep_id: number; company_id: number; weekdays: number[]; monthly_target: number }) {
  const old = s.assignments.find((a) => a.company_id === d.company_id)
  const rep = reps.find((r) => r.id === d.rep_id)!
  s.assignments = [...s.assignments.filter((a) => a !== old), link(old?.rep_id === rep.id ? old.id : ++n, rep, companies.find((c) => c.id === d.company_id)!, d.weekdays, d.monthly_target)]
  return old?.rep_id !== rep.id
}
/** What only the supervisor may do. Undefined when the address is not one of these. */
async function manage(method: string, a: string, id: string | undefined, b: string | undefined, body: unknown): Promise<Response | undefined> {
  if (a === 'overview') return reply(overview())
  if (a === 'expiring') return reply(expiring())
  if (a === 'stores') {
    const d = body as ManagedStore & { rep_id: number; company_id: number; weekdays: number[]; monthly_target: number; stores: { name: string; market: string | null; phone: string | null }[] }
    const add = (x: Partial<ManagedStore>) => { const s: ManagedStore = { id: ++n, name: '', market: null, contact_name: null, phone: null, latitude: null, longitude: null, is_active: true, assignments: [], ...x }; stores.push(s); return s }
    if (method === 'GET') return reply([...stores].sort((x, y) => x.name.localeCompare(y.name, 'ar')))
    if (id === 'bulk') {
      const added: string[] = [], skipped: string[] = []
      for (const x of d.stores) {
        if (stores.some((s) => s.name === x.name && (s.market ?? '') === (x.market ?? ''))) skipped.push(x.name)
        else { assign(add(x), d); added.push(x.name) }
      }
      if (added.length) notify(d.rep_id, added.length === 1 ? `أضاف ${supervisor.name} إلى محلاتك: ${added[0]}.` : `أضاف ${supervisor.name} محلات جديدة إلى قائمتك (${added.length}).`, added.length === 1 ? null : added.join('، '))
      return reply({ added, skipped })
    }
    if (!id) return reply(add(d), 201)
    const s = stores.find((x) => x.id === Number(id))!
    if (b === 'assignments') { if (assign(s, d)) notify(d.rep_id, `أضاف ${supervisor.name} إلى محلاتك: ${s.name}.`, null) } else Object.assign(s, d)
    return reply(s)
  }
  if (a === 'assignments') { stores.forEach((s) => { s.assignments = s.assignments.filter((x) => x.id !== Number(id)) }); return reply({}) }
  if (a === 'products' && method !== 'GET') {
    const old = products.get(Number(id))
    if (b === 'image') {
      const src = await readFile((body as FormData).get('image') as Blob)
      const path = `demo/${id}-${++n}`
      images[path.split('/').pop()!] = src
      Object.assign(old!, { image_path: path, image_needs_review: false })
      return reply(old)
    }
    const d = body as Product & { category_id: number }
    const p = old ?? { id: ++n, code: '', name: '', packing: null, image_path: null, is_active: true, image_needs_review: false }
    const { name, packing, category_id, is_active, image_needs_review = p.image_needs_review } = d
    Object.assign(p, { name, packing, is_active, image_needs_review })
    products.set(p.id, p)
    for (const c of companies.flatMap((x) => x.categories)) {
      if (c.id === category_id) { if (!c.products.includes(p)) c.products.push(p) } else c.products = c.products.filter((x) => x !== p)
    }
    return reply(p)
  }
}

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const refuse = (message: string, status: number) => reply({ message }, status)

export async function handle(method: string, url: string, body?: unknown): Promise<Response> {
  await new Promise((r) => setTimeout(r, 250))
  const { pathname, searchParams } = new URL(url, 'http://demo')
  const [, , a, id, b] = pathname.split('/')
  if (a === 'login') {
    me = accounts.find((x) => x.username === (body as { username: string }).username) ?? me
    told(me.username)
  }
  if (a === 'login' || a === 'me') return reply(me)
  if (a === 'users') return method === 'GET' ? reply(users.filter((u) => me.role === 'general_manager' || (me.role === 'supervisor' ? u.manager_id === me.id : u.role === 'supervisor' || u.role === 'rep'))) : saveUser(Number(id), body as User)
  if (a === 'month') return reply(month(searchParams))
  if (a?.startsWith('month.')) return refuse('هذه نسخة تجربة لا تنزّل ملفات. نموذج الملفين مرفق في المحادثة.', 409)
  if (me.role !== 'rep') {
    const done = await manage(method, a!, id, b, body)
    if (done) return done
  }
  if (a === 'schedule') return reply(schedule())
  if (a === 'week') return reply(week())
  if (a === 'products') return reply(me.role === 'rep' ? companies.filter((c) => stores.some((s) => s.assignments.some((x) => x.rep_id === me.id && x.company_id === c.id))).map((c) => ({ ...c, categories: c.categories.map((k) => ({ ...k, products: k.products.filter((p) => p.is_active !== false) })) })) : companies)
  if (a === 'notifications') {
    if (method === 'POST') { me.unread_notifications = 0; notices.get(me.id)!.forEach((x) => { x.read_at ??= new Date().toISOString() }) }
    return reply(notices.get(me.id))
  }
  if (a === 'photos') { visits.forEach((v) => { v.photos = v.photos.filter((p) => p.id !== id) }); return new Response(null, { status: 204 }) }
  if (a === 'stores') {
    Object.assign(stores.find((s) => s.id === Number(id))!, body)
    return reply(body)
  }
  if (a !== 'visits') return new Response(null, { status: 204 })
  if (!id) {
    const store = searchParams.get('store_id')
    const status = searchParams.get('status')?.split(',')
    const rep = me.role === 'rep' ? me.id : Number(searchParams.get('rep_id'))
    const sup = Number(searchParams.get('supervisor_id'))
    const [from, to] = [searchParams.get('from'), searchParams.get('to')]
    const data = [...visits.values()].filter((v) => (me.role === 'rep' || readable(v)) && (!store || v.store_id === Number(store)) && (!status || status.includes(v.status)) && (!rep || v.rep.id === rep) && (!sup || v.supervisor.id === sup) && (!from || v.visited_on >= from) && (!to || v.visited_on <= to)).reverse().sort((x, y) => y.visited_on.localeCompare(x.visited_on)).map(row)
    return reply({ data, current_page: 1, last_page: 1, total: data.length })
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
  if (!v || (me.role !== 'rep' && v.status === 'draft')) return refuse('غير موجود.', 404)
  if (b === 'photos') {
    const form = body as FormData
    const pid = String(form.get('id'))
    const src = await readFile(form.get('photo') as Blob)
    photos.set(pid, src)
    v.photos.push({ id: pid, product_id: Number(form.get('product_id')) })
  }
  if (b === 'reopen') {
    if (v.status !== 'submitted') return refuse('اعتمد المشرف هذا التقرير، فلا يمكن تعديله.', 409)
    move(v, 'draft', me)
  }
  if (b === 'submit' && v.status !== 'submitted') { v.submitted_at = new Date().toISOString(); move(v, 'submitted', me); notify(supervisor.id, `أرسل ${me.name} تقرير ${v.store.name}.`, null, v) }
  if (b === 'approve' || b === 'return') {
    if (v.status !== 'submitted') return refuse('تغيّرت حالة هذا التقرير.', 409)
    const note = (body as { note: string | null }).note
    move(v, b === 'approve' ? 'approved' : 'returned', supervisor, note)
    if (b === 'return') notify(v.rep.id, `أُرجع تقرير ${v.store.name}.`, note, v)
  }
  if (b === 'approve') notify(manager.id, `اعتمد ${supervisor.name} تقرير ${v.store.name}.`, (body as { note: string | null }).note, v)
  if (b === 'raise' && v.status === 'approved') {
    const note = (body as { note: string | null }).note
    move(v, 'raised', manager, note)
    notify(top.id, `رفع ${manager.name} تقرير ${v.store.name}.`, note, v)
  }
  if (b === 'seen' && v.status === 'raised') move(v, 'seen', top)
  const hidden: Status[] = me.role === 'rep' ? ['approved', 'raised'] : me.role === 'supervisor' ? ['raised'] : []
  return reply({ ...v, status_changes: v.status_changes.map((c) => (hidden.includes(c.to_status) ? { ...c, note: null } : c)) })
}
