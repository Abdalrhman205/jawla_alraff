import { useSyncExternalStore } from 'react'
import { api, ApiError, OfflineError } from './api'
import { db, getCache, setCache } from './db'
import { today } from './format'
import { clearRemote } from './remote'
import type { Point } from './geo'
import type { Assignment, Company, Count, Draft, Me, Notice, Visit, VisitRow } from './types'

export type SyncState = 'idle' | 'syncing' | 'offline' | 'auth' | 'error'
let state: SyncState = 'idle'
const listeners = new Set<() => void>()
const setState = (s: SyncState) => { state = s; listeners.forEach((l) => l()) }
export const useSyncState = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => state)

let running: Promise<void> | null = null
let again = false
let timer: ReturnType<typeof setTimeout> | undefined

/** Sends everything waiting on the phone. Calls made while it runs are merged into one more round. */
export function sync(): Promise<void> {
  if (running) { again = true; return running }
  running = (async () => {
    do { again = false; await round() } while (again)
  })().finally(() => { running = null })
  return running
}
export function syncSoon() { clearTimeout(timer); timer = setTimeout(() => void sync(), 2500) }

async function round() {
  const me = await getCache<Me>('me')
  if (!me) return
  setState('syncing')
  try {
    // Another tab may be sending the same drafts.
    const work = () => pushAll(me.id)
    if (navigator.locks && import.meta.env.MODE !== 'demo') await navigator.locks.request('jawla-sync', work)
    else await work()
    await refresh()
    setState('idle')
  } catch (e) {
    // Sending is always the rep's own action, so a report that did not arrive never goes out later by itself.
    await db.drafts.where({ userId: me.id }).modify({ submit: 0 })
    setState(e instanceof OfflineError ? 'offline' : e instanceof ApiError && e.status === 401 ? 'auth' : 'error')
  }
}

async function pushAll(userId: number) {
  for (const draft of await db.drafts.where({ userId }).toArray()) {
    if (draft.error) continue
    try {
      await push(draft)
    } catch (e) {
      // A refusal concerns this visit alone, so it is shown on the visit and the others continue.
      if (e instanceof ApiError && e.status < 500 && ![401, 419, 429].includes(e.status)) {
        await db.drafts.update(draft.id, { error: e.message, submit: 0, discard: 0 })
      } else throw e
    }
  }
}

/** The earlier answer was lost and the report has moved on, so the phone's copy is no longer needed. */
const alreadySent = (e: unknown) => { if (!(e instanceof ApiError && e.status === 409)) throw e }

async function push(draft: Draft) {
  const path = `visits/${draft.id}`
  if (draft.discard) {
    await api('DELETE', path).catch(alreadySent)
    return forget(draft.id)
  }
  if (draft.dirty) {
    await api('PUT', path, payload(draft))
    // An edit made while this was travelling stays marked for the next round.
    await db.drafts.where('id').equals(draft.id).and((d) => d.updatedAt === draft.updatedAt).modify({ dirty: 0 })
  }
  for (const photo of await db.photos.where({ visitId: draft.id }).toArray()) {
    if (photo.removed) {
      if (photo.uploaded) await api('DELETE', `photos/${photo.id}`).catch((e) => { if (!(e instanceof ApiError && e.status === 404)) throw e })
      await db.photos.delete(photo.id)
    } else if (!photo.uploaded && photo.blob) {
      const form = new FormData()
      form.append('id', photo.id)
      form.append('product_id', String(photo.productId))
      form.append('photo', photo.blob, 'shelf.jpg')
      await api('POST', `${path}/photos`, form)
      await db.photos.update(photo.id, { uploaded: 1 })
    }
  }
  const now = await db.drafts.get(draft.id)
  if (now?.submit && !now.dirty) {
    await api('POST', `${path}/submit`).then(() => markSent(now), alreadySent)
    await forget(draft.id)
  } else if (now?.dirty) again = true
}

/** Shows the store as sent at once, without waiting for the next reading of the schedule. */
async function markSent(d: Draft) {
  const schedule = await getCache<Assignment[]>('schedule')
  if (!schedule) return
  await setCache('schedule', schedule.map((a) => (a.store.id !== d.storeId || a.company.id !== d.companyId ? a : {
    ...a,
    sent_this_month: a.sent_this_month + (d.sentBefore || d.visitedOn.slice(0, 7) !== today().slice(0, 7) ? 0 : 1),
    today: d.visitedOn === today() ? [{ id: d.id, visited_on: d.visitedOn, status: 'submitted' as const }, ...a.today.filter((v) => v.id !== d.id)] : a.today,
  })))
}

const forget = (id: string) => db.transaction('rw', db.drafts, db.photos, async () => {
  await db.photos.where({ visitId: id }).delete()
  await db.drafts.delete(id)
})

export function payload(d: Draft) {
  const int = (s: string) => (s === '' ? null : Number(s))
  return {
    store_id: d.storeId, company_id: d.companyId, visited_on: d.visitedOn, phone: d.phone || null,
    ...(d.latitude != null && { latitude: d.latitude, longitude: d.longitude }),
    items: Object.entries(d.items).filter(([, c]) => c.available !== null).map(([id, c]) => ({
      product_id: Number(id), is_available: c.available, box_qty: int(c.box), carton_qty: int(c.carton),
      expires: /^\d{4}-\d{2}$/.test(c.expires) ? c.expires : null, note: c.note.trim() || null,
    })),
  }
}

/** Keeps a copy of what the rep needs so every screen opens without a connection. */
export async function refresh() {
  const me = await api<Me>('GET', 'me')
  // Signed out while this was travelling.
  const current = async () => (await getCache<Me>('me'))?.id === me.id
  if (!(await current())) return
  await setCache('me', me)
  if (me.role !== 'rep') {
    const notices = await api<Notice[]>('GET', 'notifications')
    if (await current()) await setCache('notices', notices)
    return
  }
  const [schedule, products, returned, drafts, notices] = await Promise.all([
    api<Assignment[]>('GET', 'schedule'), api<Company[]>('GET', 'products'),
    api<{ data: VisitRow[] }>('GET', 'visits?status=returned'), api<{ data: VisitRow[] }>('GET', 'visits?status=draft'),
    api<Notice[]>('GET', 'notifications'),
  ])
  if (!(await current())) return
  await db.cache.bulkPut([
    { key: 'schedule', value: schedule }, { key: 'products', value: products }, { key: 'open', value: [...returned.data, ...drafts.data] }, { key: 'notices', value: notices },
  ])
}

export async function login(username: string, password: string) {
  const me = await api<Me>('POST', 'login', { username, password })
  const previous = await getCache<Me>('me')
  if (previous && previous.id !== me.id) await db.cache.clear()
  clearRemote()
  await setCache('me', me)
  setState('idle')
  void sync()
}

/** Unsent visits stay on the phone and are sent when the same rep signs in again. */
export async function logout() {
  await api('POST', 'logout').catch((e) => { if (!(e instanceof ApiError)) throw e })
  await db.cache.clear()
  clearRemote()
  setState('idle')
}

/** Brings a returned or unfinished report from the server into an editable draft. */
export async function openForEditing(id: string, userId: number) {
  if (await db.drafts.get(id)) return
  const v = await api<Visit>('GET', `visits/${id}`)
  if (v.status !== 'draft' && v.status !== 'returned') throw new ApiError(409, 'أُرسل هذا التقرير ولا يمكن تعديله.')
  const items: Record<number, Count> = {}
  for (const i of v.items) {
    items[i.product_id] = { available: i.is_available, box: String(i.box_qty ?? ''), carton: String(i.carton_qty ?? ''), expires: i.expires_on?.slice(0, 7) ?? '', note: i.note ?? '' }
  }
  await db.transaction('rw', db.drafts, db.photos, async () => {
    await db.photos.bulkPut(v.photos.filter((p) => p.product_id).map((p) => ({ id: p.id, visitId: id, productId: p.product_id!, blob: null, uploaded: 1 as const, removed: 0 as const })))
    await db.drafts.add({
      id, userId, storeId: v.store_id, companyId: v.company_id, visitedOn: v.visited_on.slice(0, 10), phone: v.phone ?? '', items,
      returnReason: v.status === 'returned' ? v.status_changes.findLast((c) => c.to_status === 'returned')?.note ?? '' : null,
      sentBefore: v.submitted_at ? 1 : 0, dirty: 0, submit: 0, discard: 0, error: null, updatedAt: Date.now(),
    })
  })
}

/** Sends one report now. Resolves to null when the server has it, or to the reason it does not. */
export async function send(id: string, at?: Point): Promise<string | null> {
  await db.drafts.update(id, { submit: 1, error: null, ...(at && { latitude: at.latitude, longitude: at.longitude, dirty: 1 }) })
  await sync()
  const left = await db.drafts.get(id)
  if (!left) return null
  return left.error ?? (state === 'offline' ? 'لم يُرسل التقرير لأن الإنترنت مقطوع. اتصل ثم اضغط إرسال مرة أخرى.' : 'لم يُرسل التقرير. أعد المحاولة بعد قليل.')
}

/** Goes back to a report sent today that the supervisor has not acted on yet. It stays the same visit. */
export async function reopen(id: string, userId: number) {
  await api('POST', `visits/${id}/reopen`)
  await openForEditing(id, userId)
  void sync()
}

export async function edit(id: string, change: (d: Draft) => void) {
  await db.drafts.where('id').equals(id).modify((d) => {
    if (d.submit) return
    change(d)
    d.dirty = 1
    d.error = null
    d.updatedAt = Math.max(Date.now(), d.updatedAt + 1)
  })
  syncSoon()
}

export function startAutoSync() {
  const go = () => void sync()
  const visible = () => { if (document.visibilityState === 'visible') go() }
  addEventListener('online', go)
  addEventListener('offline', () => setState('offline'))
  document.addEventListener('visibilitychange', visible)
  setInterval(visible, 60_000)
  go()
}
