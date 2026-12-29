export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}
/** The request never reached the server. */
export class OfflineError extends Error {}

export type Transport = (method: string, path: string, body?: unknown) => Promise<Response>

const cookie = (name: string) => decodeURIComponent(document.cookie.split('; ').find((c) => c.startsWith(name + '='))?.slice(name.length + 1) ?? '')

let transport: Transport = async (method, path, body) => {
  const form = body instanceof FormData
  return fetch(path, {
    method,
    credentials: 'same-origin',
    headers: { Accept: 'application/json', 'X-XSRF-TOKEN': cookie('XSRF-TOKEN'), ...(form || body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: form ? body : body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(form ? 90_000 : 25_000),
  })
}
export const setTransport = (t: Transport) => { transport = t }

export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const send = async (m: string, p: string, b?: unknown) => {
    try { return await transport(m, p, b) } catch { throw new OfflineError('لا يوجد اتصال بالإنترنت.') }
  }
  let res = await send(method, '/api/' + path, body)
  if (res.status === 419) {
    await send('GET', '/sanctum/csrf-cookie')
    res = await send(method, '/api/' + path, body)
  }
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const first = data?.errors && (Object.values(data.errors)[0] as string[])[0]
    const known: Record<number, string> = { 401: 'انتهت الجلسة. سجّل الدخول من جديد.', 413: 'الصورة أكبر من المسموح.', 429: 'محاولات كثيرة. انتظر دقيقة ثم أعد المحاولة.' }
    throw new ApiError(res.status, known[res.status] ?? first ?? ((res.status < 500 && data?.message) || 'حدث خطأ في الخادم. أعد المحاولة بعد قليل.'))
  }
  return data as T
}
