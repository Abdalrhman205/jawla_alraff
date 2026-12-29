import { useLiveQuery } from 'dexie-react-hooks'
import { db, getCache, uuid } from './db'
import { today } from './format'
import type { Assignment, Company, Draft, Me, Notice, Product, VisitRow } from './types'

const cached = <T,>(key: string) => () => getCache<T>(key).then((v) => v ?? null)
/** undefined while reading the phone, null when nothing is stored. */
export const useMe = () => useLiveQuery(cached<Me>('me'))
export const useSchedule = () => useLiveQuery(cached<Assignment[]>('schedule'))
export const useCatalog = () => useLiveQuery(cached<Company[]>('products'))
export const useOpenVisits = () => useLiveQuery(cached<VisitRow[]>('open'))
export const useNotices = () => useLiveQuery(cached<Notice[]>('notices'))
export const useDrafts = (userId?: number) => useLiveQuery(() => (userId ? db.drafts.where({ userId }).filter((d) => !d.discard).toArray() : []), [userId])
export const useDraft = (id: string) => useLiveQuery(() => db.drafts.get(id).then((d) => d ?? null), [id])
export const usePhotos = (visitId: string) => useLiveQuery(() => db.photos.where({ visitId }).filter((p) => !p.removed).toArray(), [visitId])

/** Visits on this phone that the server does not fully have yet. */
export const useWaiting = (userId?: number) => useLiveQuery(async () => {
  if (!userId) return 0
  const drafts = await db.drafts.where({ userId }).toArray()
  const photos = new Set((await db.photos.filter((p) => !p.uploaded || !!p.removed).toArray()).map((p) => p.visitId))
  return drafts.filter((d) => d.dirty || d.submit || d.discard || photos.has(d.id)).length
}, [userId]) ?? 0

export const counted = (d: Draft) => Object.values(d.items).filter((c) => c.available !== null).length
export const productsOf = (company?: Company): Product[] => company?.categories.flatMap((c) => c.products) ?? []

export async function startVisit(a: Assignment, me: Me): Promise<string> {
  // An untouched visit from today is reused, so tapping twice never leaves empty copies.
  const empty = await db.drafts.where({ storeId: a.store.id }).filter((d) => d.userId === me.id && d.companyId === a.company.id && !d.submit && !d.discard && d.returnReason === null && !d.sentBefore && !Object.keys(d.items).length && d.visitedOn === today()).first()
  if (empty) return empty.id
  const id = uuid()
  await db.drafts.add({ id, userId: me.id, storeId: a.store.id, companyId: a.company.id, visitedOn: today(), phone: a.store.phone ?? '', items: {}, returnReason: null, sentBefore: 0, dirty: 0, submit: 0, discard: 0, error: null, updatedAt: Date.now() })
  return id
}
