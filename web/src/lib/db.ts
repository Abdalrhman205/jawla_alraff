import Dexie, { type Table } from 'dexie'
import type { Draft, Photo } from './types'

class JawlaDb extends Dexie {
  drafts!: Table<Draft, string>
  photos!: Table<Photo, string>
  cache!: Table<{ key: string; value: unknown }, string>

  constructor() {
    super('jawla')
    this.version(1).stores({ drafts: 'id, userId, storeId', photos: 'id, visitId', cache: 'key' })
  }
}

export const db = new JawlaDb()

export const setCache = (key: string, value: unknown) => db.cache.put({ key, value })
export const getCache = async <T>(key: string) => (await db.cache.get(key))?.value as T | undefined

/** crypto.randomUUID exists only on HTTPS pages; this also works on a local network address. */
export function uuid(): string {
  if (crypto.randomUUID) return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6]! & 15) | 64
  b[8] = (b[8]! & 63) | 128
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
