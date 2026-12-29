import { Eye, EyeOff, LoaderCircle, LockKeyhole, UserRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import hijaz from '../assets/hijaz.png'
import nawras from '../assets/nawras.png'
import { ShelfScene } from '../components/ShelfScene'
import { Alert, Button } from '../components/ui'
import { login } from '../lib/sync'

const field = 'min-h-13 w-full rounded-xl border border-line bg-ground focus:border-brand focus:bg-white'

export default function Login({ demo }: { demo?: string }) {
  const nav = useNavigate()
  const [username, setUsername] = useState(demo ?? '')
  const [password, setPassword] = useState(demo ? 'demo' : '')
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failures, setFailures] = useState(0)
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
      setFailures(failures + 1)
      setBusy(false)
    }
  }

  return (
    <main className="grid min-h-dvh bg-ground max-lg:content-start lg:grid-cols-[1.1fr_1fr]">
      <section className="grid content-center justify-items-center bg-brand px-6 pt-[calc(2.5rem+env(safe-area-inset-top))] pb-20 text-center text-white lg:pb-10">
        <h1 className="text-5xl leading-tight font-black lg:text-7xl">جولة الرف</h1>
        <ShelfScene className="mt-4 w-full max-w-80 lg:max-w-lg" />
        <p className="mt-5 text-lg font-semibold">تابع رفوف محلاتك، زيارة بعد زيارة</p>
      </section>
      <div className="grid content-center justify-items-center px-4 pb-8 max-lg:-mt-10">
        <form key={failures} onSubmit={submit} className={`grid w-full max-w-md gap-4 rounded-3xl bg-white p-6 shadow-lg shadow-brand/15 ${failures ? 'animate-shake' : ''}`}>
          <h2 className="text-2xl font-extrabold">تسجيل الدخول</h2>
          {error && <Alert>{error}</Alert>}
          {demo && <div role="group" aria-label="ادخل بدور" className="grid grid-cols-2 gap-2">{[['rep1', 'مندوب'], ['sup1', 'مشرف'], ['mgr1', 'مدير'], ['gm1', 'مدير عام']].map(([name, text]) => <button key={name} type="button" aria-pressed={username === name} onClick={() => setUsername(name!)} className={`min-h-12 rounded-xl border-2 font-bold ${username === name ? 'border-brand bg-brand/8 text-brand-deep' : 'border-line'}`}>{text}</button>)}</div>}
          <label className="grid gap-1.5 text-sm font-bold">اسم المستخدم
            <span className="relative">
              <UserRound className="pointer-events-none absolute inset-y-0 right-4 my-auto size-5 text-brand" />
              <input className={`${field} pr-12 pl-4`} autoComplete="username" autoCapitalize="none" spellCheck={false} required readOnly={!!demo} value={username} onChange={(e) => setUsername(e.target.value)} />
            </span>
          </label>
          <div className="grid gap-1.5 text-sm font-bold">
            <label htmlFor="password">كلمة المرور</label>
            <div className="relative">
              <LockKeyhole className="pointer-events-none absolute inset-y-0 right-4 my-auto size-5 text-brand" />
              <input id="password" className={`${field} px-12`} type={shown ? 'text' : 'password'} autoComplete="current-password" required readOnly={!!demo} value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'} className="absolute inset-y-0 left-0 grid w-12 place-items-center text-muted">{shown ? <EyeOff /> : <Eye />}</button>
            </div>
          </div>
          <Button look="accent" type="submit" disabled={busy} className="mt-1 min-h-13 text-lg">{busy ? <LoaderCircle className="animate-spin" aria-label="جارٍ الدخول" /> : 'دخول'}</Button>
          <p className="text-center text-sm text-muted">{demo ? 'نسخة تجربة: اختر الدور ثم اضغط «دخول».' : 'نسيت كلمة المرور؟ اطلبها من إدارة الشركة.'}</p>
        </form>
        <div className="mt-8 flex items-center justify-center gap-8">
          <img src={nawras} alt="مجموعة النورس القابضة" className="h-20" />
          <img src={hijaz} alt="شركة الحجاز" className="h-20" />
        </div>
      </div>
    </main>
  )
}
