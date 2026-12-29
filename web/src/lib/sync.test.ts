import { beforeEach, expect, test } from 'vitest'
import { setTransport } from './api'
import { db, getCache, setCache } from './db'
import { emptyCount, today } from './format'
import { edit, send, sync } from './sync'
import type { Assignment, Draft } from './types'

const me = { id: 1, role: 'rep' }
let log: string[]
let answer: (key: string) => Response | undefined | Promise<Response | undefined>
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const writes = () => log.filter((l) => !l.startsWith('GET'))
const draft = (id: string, more: Partial<Draft> = {}): Draft => ({
  id, userId: 1, storeId: 1, companyId: 1, visitedOn: '2026-07-28', phone: '', items: { 5: { ...emptyCount, available: true, box: '4' } },
  returnReason: null, sentBefore: 0, dirty: 1, submit: 0, discard: 0, error: null, updatedAt: 1, ...more,
})

beforeEach(async () => {
  await Promise.all([db.drafts.clear(), db.photos.clear(), db.cache.clear()])
  await setCache('me', me)
  log = []
  answer = () => undefined
  setTransport(async (method, path) => {
    const key = `${method} ${path.replace('/api/', '')}`
    log.push(key)
    const special = await answer(key)
    return special ?? (path.endsWith('/me') ? json(me) : path.includes('visits?') ? json({ data: [] }) : method === 'DELETE' ? new Response(null, { status: 204 }) : json([]))
  })
})

test('sends the visit, then its photos, then submits, and only then leaves the phone', async () => {
  await db.drafts.add(draft('a', { submit: 1 }))
  await db.photos.add({ id: 'p', visitId: 'a', productId: 5, blob: new Blob(['x']), uploaded: 0, removed: 0 })
  await sync()
  expect(writes()).toEqual(['PUT visits/a', 'POST visits/a/photos', 'POST visits/a/submit'])
  expect(await db.drafts.count()).toBe(0)
  expect(await db.photos.count()).toBe(0)
})
test('a lost connection keeps the count, says why, and waits for the rep to press send again', async () => {
  await db.drafts.add(draft('a'))
  answer = (k) => { if (k.endsWith('submit')) throw new TypeError('network') }
  expect(await send('a')).toContain('الإنترنت مقطوع')
  expect(await db.drafts.get('a')).toMatchObject({ submit: 0, dirty: 0 })
  log = []
  answer = () => undefined
  await sync()
  expect(writes()).toEqual([])
  expect(await send('a')).toBeNull()
  expect(writes()).toEqual(['POST visits/a/submit'])
  expect(await db.drafts.count()).toBe(0)
})
test('an edit made while saving is sent too', async () => {
  await db.drafts.add(draft('a'))
  let first = true
  answer = async (k) => { if (k === 'PUT visits/a' && first) { first = false; await edit('a', (d) => { d.items[5]!.box = '9' }) } return undefined }
  await sync()
  expect(writes()).toEqual(['PUT visits/a', 'PUT visits/a'])
  expect(await db.drafts.get('a')).toMatchObject({ dirty: 0, items: { 5: { box: '9' } } })
})
test('a refused visit shows its reason and does not block the others', async () => {
  await db.drafts.bulkAdd([draft('a', { submit: 1 }), draft('b', { submit: 1 })])
  answer = (k) => (k === 'PUT visits/a' ? json({ message: 'هذا المحل غير معيّن لك.' }, 403) : undefined)
  await sync()
  expect(await db.drafts.toArray()).toMatchObject([{ id: 'a', submit: 0, error: 'هذا المحل غير معيّن لك.' }])
})
test('an ended session keeps the count', async () => {
  await db.drafts.add(draft('a', { submit: 1 }))
  answer = () => json({}, 401)
  await sync()
  expect(await db.drafts.get('a')).toMatchObject({ submit: 0, dirty: 1, error: null })
})
test('another rep on the same phone never sends this rep’s visits', async () => {
  await db.drafts.add(draft('a', { userId: 2, submit: 1 }))
  await sync()
  expect(writes()).toEqual([])
  expect(await db.drafts.count()).toBe(1)
})
test('a report being sent cannot be edited', async () => {
  await db.drafts.add(draft('a', { submit: 1 }))
  await edit('a', (d) => { d.items = {} })
  expect(Object.keys((await db.drafts.get('a'))!.items)).toHaveLength(1)
})

test('a sent report shows as sent at once, even before the schedule is read again', async () => {
  const row = { store: { id: 1 }, company: { id: 1 }, sent_this_month: 1, today: [] }
  await setCache('schedule', [row, { ...row, store: { id: 2 } }])
  await db.drafts.add(draft('a', { visitedOn: today() }))
  answer = (k) => { if (k === 'GET me') throw new TypeError('network') }
  expect(await send('a', { latitude: 32.8, longitude: 13.1 })).toBeNull()
  const [one, two] = (await getCache<Assignment[]>('schedule'))!
  expect(one).toMatchObject({ sent_this_month: 2, today: [{ id: 'a', status: 'submitted' }] })
  expect(two).toMatchObject({ sent_this_month: 1, today: [] })
})
