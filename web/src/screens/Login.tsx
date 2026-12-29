import { Eye, EyeOff, LoaderCircle } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import hijaz from '../assets/hijaz.png'
import nawras from '../assets/nawras.png'
import { Alert, Button } from '../components/ui'
import { login } from '../lib/sync'

const field = 'min-h-13 w-full rounded-xl border border-line bg-ground px-4 focus:border-navy focus:bg-white'

export default function Login({ demo }: { demo?: boolean }) {
  const nav = useNavigate()
  const [username, setUsername] = useState(demo ? 'rep1' : '')
  const [password, setPassword] = useState(demo ? 'demo' : '')
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await login(username.trim(), password)
      nav('/', { replace: true })
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <main className="grid min-h-dvh content-start bg-ground sm:content-center sm:bg-navy">
      <div className="mx-auto w-full max-w-md sm:overflow-hidden sm:rounded-3xl sm:bg-ground">
        <div className="bg-navy px-6 pt-[calc(3rem+env(safe-area-inset-top))] pb-20 text-center text-white">
          <h1 className="text-4xl font-black">جولة الرف</h1>
          <p className="mt-2 text-white/75">زيارات المحلات وتقارير الرف</p>
          <Shelf />
        </div>
        <form onSubmit={submit} className="relative mx-4 -mt-10 mb-6 grid gap-4 rounded-3xl bg-white p-6 shadow-lg shadow-navy/10">
          <h2 className="text-xl font-extrabold">تسجيل الدخول</h2>
          {error && <Alert>{error}</Alert>}
          <label className="grid gap-1.5 text-sm font-bold">اسم المستخدم
            <input className={field} dir="ltr" autoComplete="username" autoCapitalize="none" spellCheck={false} required readOnly={demo} value={username} onChange={(e) => setUsername(e.target.value)} />
          </label>
          <div className="grid gap-1.5 text-sm font-bold">
            <label htmlFor="password">كلمة المرور</label>
            <div className="relative">
              <input id="password" className={`${field} pr-14`} dir="ltr" type={shown ? 'text' : 'password'} autoComplete="current-password" required readOnly={demo} value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'} className="absolute inset-y-0 right-1 grid w-12 place-items-center text-muted">{shown ? <EyeOff /> : <Eye />}</button>
            </div>
          </div>
          <Button look="gold" type="submit" disabled={busy} className="min-h-13 text-lg">{busy ? <LoaderCircle className="animate-spin" aria-label="جارٍ الدخول" /> : 'دخول'}</Button>
          <p className="text-center text-sm text-muted">{demo ? 'نسخة تجربة: البيانات جاهزة، اضغط «دخول».' : 'نسيت كلمة المرور؟ اطلبها من إدارة الشركة.'}</p>
        </form>
        <div className="flex items-center justify-center gap-8 px-6 pb-8">
          <img src={nawras} alt="مجموعة النورس القابضة" className="h-20" />
          <img src={hijaz} alt="شركة الحجاز" className="h-20" />
        </div>
      </div>
    </main>
  )
}

/** A stocked shelf with one gap: what the rep is sent to find. */
function Shelf() {
  const boxes = [38, 52, 44, 0, 56, 40, 50]
  return (
    <svg viewBox="0 0 260 72" className="mx-auto mt-6 w-64" aria-hidden="true">
      {boxes.map((h, i) => h ? <rect key={i} x={10 + i * 35} y={64 - h} width="29" height={h} rx="4" fill={i === 1 || i === 5 ? '#C9A45C' : '#ffffff'} opacity={i === 1 || i === 5 ? 1 : 0.22} />
        : <rect key={i} x={11 + i * 35} y={17} width="27" height="46" rx="4" fill="none" stroke="#C9A45C" strokeWidth="2" strokeDasharray="5 4" />)}
      <rect y="64" width="260" height="5" rx="2.5" fill="#fff" />
    </svg>
  )
}
