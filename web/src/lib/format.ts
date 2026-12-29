import type { Count, Role, Status } from './types'

/** Local calendar date as YYYY-MM-DD. */
export const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const parse = (ymd: string) => { const [y, m, d] = ymd.slice(0, 10).split('-').map(Number); return new Date(y!, m! - 1, d ?? 1) }
export const longDate = (ymd: string) => parse(ymd).toLocaleDateString('ar-LY-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' })
export const shortDate = (ymd: string) => parse(ymd).toLocaleDateString('ar-LY-u-nu-latn', { day: 'numeric', month: 'long' })
export const dateTime = (iso: string) => new Date(iso).toLocaleString('ar-LY-u-nu-latn', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })

/** Expiry is a month (YYYY-MM) and means its last day. */
export function expiryState(month: string, now = new Date()): 'expired' | 'near' | null {
  if (!/^\d{4}-\d{2}$/.test(month)) return null
  const [y, m] = month.split('-').map(Number)
  const end = new Date(y!, m!, 0)
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (end < day) return 'expired'
  const lastOfTarget = new Date(day.getFullYear(), day.getMonth() + 4, 0).getDate()
  const limit = new Date(day.getFullYear(), day.getMonth() + 3, Math.min(day.getDate(), lastOfTarget))
  return end <= limit ? 'near' : null
}

const dayCount = (n: number) => (n === 1 ? 'يوم واحد' : n === 2 ? 'يومان' : n <= 10 ? `${n} أيام` : `${n} يومًا`)
/** How long until the last day of the expiry month. */
export function daysLeft(month: string, now = new Date()): string {
  const [y, m] = month.split('-').map(Number)
  const n = Math.round((Date.UTC(y!, m!, 0) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5)
  return n < 0 ? 'منتهي الصلاحية' : n === 0 ? 'ينتهي اليوم' : `باقي ${dayCount(n)}`
}

const strip = (s: string) =>
  s.toLowerCase().replace(/[\u064b-\u065f\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
/** Every typed word must appear, whatever its spelling of hamza, ta marbuta or digits. */
export const matches = (text: string, query: string) => { const t = strip(text); return strip(query).split(/\s+/).every((w) => t.includes(w)) }
export const digits = (s: string) => strip(s).replace(/\D/g, '').slice(0, 5)

export const emptyCount: Count = { available: null, box: '', carton: '', expires: '', note: '' }
export const quantity = (box: number | null | '' | string, carton: number | null | '' | string) =>
  [Number(box) ? `${box} علبة` : '', Number(carton) ? `${carton} كرتون` : ''].filter(Boolean).join(' و')

/** Arabic counts the noun differently for one, two, three to ten, and above. */
export const itemCount = (n: number) => (n === 1 ? 'صنف واحد' : n === 2 ? 'صنفان' : n % 100 >= 3 && n % 100 <= 10 ? `${n} أصناف` : n % 100 > 10 ? `${n} صنفًا` : `${n} صنف`)

export const storeCount = (n: number) => (n === 1 ? 'محل واحد' : n === 2 ? 'محلان' : n <= 10 ? `${n} محلات` : `${n} محلًا`)

export const reportCount = (n: number) => (n === 1 ? 'تقرير واحد' : n === 2 ? 'تقريران' : n % 100 >= 3 && n % 100 <= 10 ? `${n} تقارير` : `${n} تقريرًا`)
export const clock = (iso: string) => new Date(iso).toLocaleTimeString('ar-LY-u-nu-latn', { hour: 'numeric', minute: '2-digit' })

/** The same step reads differently for the person who has to act on it. */
export const statusFor = (status: Status, role: Role): string =>
  role === 'supervisor' ? ({ submitted: 'بانتظار مراجعتك', returned: 'أُرجع للمندوب' } as Partial<Record<Status, string>>)[status] ?? statusText[status] : statusText[status]

/** One store per line: name, market, phone, split by | or by the tab that Excel puts between columns. */
export const parseStores = (text: string) => text.split('\n').map((l) => l.split(/[|\t]/).map((x) => x.trim())).filter((c) => c[0]).map(([name, market, phone]) => ({ name: name!, market: market || null, phone: phone || null }))

export const dayNames = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
/** The working week starts on Saturday. */
export const weekOrder = [6, 0, 1, 2, 3, 4, 5]
export const daysText = (days: number[]) => (days.length === 7 ? 'كل يوم' : days.length === 6 && !days.includes(5) ? 'السبت إلى الخميس' : weekOrder.filter((d) => days.includes(d)).map((d) => dayNames[d]).join('، '))

export const statusText: Record<Status, string> = {
  draft: 'مسودة', submitted: 'أُرسل إلى المشرف', returned: 'مُرجع إليك', approved: 'عند المدير', raised: 'عند المدير العام', seen: 'اطّلع عليه المدير العام',
}
