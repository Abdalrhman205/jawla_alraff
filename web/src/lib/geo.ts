import type { Store } from './types'

export interface Point { latitude: number; longitude: number }
type Located = Store & Point
export const located = (s: Store): s is Located => s.latitude !== null && s.longitude !== null

/** Straight-line distance in metres. */
export function distance(a: Point, b: Point): number {
  const r = Math.PI / 180
  const h = Math.sin(((b.latitude - a.latitude) * r) / 2) ** 2 + Math.cos(a.latitude * r) * Math.cos(b.latitude * r) * Math.sin(((b.longitude - a.longitude) * r) / 2) ** 2
  return 12_742_000 * Math.asin(Math.sqrt(h))
}
export const distanceText = (m: number) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} متر` : `${(m / 1000).toFixed(1)} كم`)

/** Always goes to the nearest one left. Good enough for a day of about seven stores. */
export function nearestFirst<T extends Point>(places: T[], from?: Point): T[] {
  const left = [...places]
  const route: T[] = []
  let at = from ?? left[0]
  while (left.length && at) {
    const here = at
    const next = left.reduce((best, p) => (distance(here, p) < distance(here, best) ? p : best))
    left.splice(left.indexOf(next), 1)
    route.push(next)
    at = next
  }
  return route
}

/** Reads "32.88, 13.19", or the same pair inside a long Google Maps link. */
export function parsePoint(text: string): Point | null {
  const t = text.trim().replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.')
  const num = '(-?\\d{1,3}\\.\\d+)'
  const m = t.match(new RegExp(`^${num}[\\s,،]+${num}$`)) ?? t.match(new RegExp(`!3d${num}!4d${num}`)) ?? t.match(new RegExp(`(?:q=|query=|destination=|@)${num}(?:,|%2C)${num}`))
  if (!m) return null
  const [latitude, longitude] = [Number(m[1]), Number(m[2])]
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null
}

const pair = (p: Point) => `${p.latitude},${p.longitude}`
const maps = (path: string, query: Record<string, string>) => `https://www.google.com/maps/${path}/?${new URLSearchParams({ api: '1', ...query })}`

/** Google Maps links need no key. Without a saved place the store is searched by name. */
export const directionsUrl = (s: Store) =>
  located(s) ? maps('dir', { destination: pair(s), travelmode: 'driving' }) : maps('search', { query: [s.name, s.market].filter(Boolean).join(' ') })

/** Phone browsers accept three stops before the destination, so a longer day is split into parts of four. */
export function routeUrls(route: Point[]): string[] {
  const urls = []
  for (let i = 0; i < route.length; i += 4) {
    const part = route.slice(i, i + 4)
    const stops = part.slice(0, -1).map(pair).join('|')
    urls.push(maps('dir', { destination: pair(part.at(-1)!), travelmode: 'driving', ...(stops && { waypoints: stops }) }))
  }
  return urls
}

export function myPosition(): Promise<Point & { accuracy: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('هذا المتصفح لا يدعم تحديد الموقع.'))
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy }),
      (e) => reject(new Error(e.code === 1 ? 'اسمح للموقع بالوصول إلى مكانك من إعدادات المتصفح، ثم أعد المحاولة.' : 'تعذّر تحديد مكانك. شغّل خدمة الموقع في الهاتف ثم أعد المحاولة.')),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    )
  })
}
