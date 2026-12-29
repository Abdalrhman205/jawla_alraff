import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Alert, Button, TopBar } from '../components/ui'
import { api } from '../lib/api'
import { useWaiting } from '../lib/data'
import { logout } from '../lib/sync'
import type { Me } from '../lib/types'

export default function Account({ me }: { me: Me }) {
  const nav = useNavigate()
  const waiting = useWaiting(me.id)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  async function change(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    setError('')
    setDone(false)
    try {
      await api('PUT', 'me/password', Object.fromEntries(new FormData(form)))
      form.reset()
      setDone(true)
    } catch (e) { setError((e as Error).message) }
  }
  return (
    <>
      <TopBar title={me.name} sub={me.role_label} />
      <main className="mx-auto grid max-w-md gap-4 p-4 pb-28">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-2xl border border-line bg-white p-4">
          <dt className="text-muted">اسم المستخدم</dt><dd className="font-bold" dir="ltr">{me.username}</dd>
          {me.manager && <><dt className="text-muted">المسؤول المباشر</dt><dd className="font-bold">{me.manager.name}</dd></>}
        </dl>
        <form onSubmit={change} className="grid gap-3 rounded-2xl border border-line bg-white p-4">
          <h2 className="font-extrabold">تغيير كلمة المرور</h2>
          {done && <p role="status" className="rounded-xl bg-ok-soft p-3 text-sm font-bold text-ok">تغيّرت كلمة المرور.</p>}
          {[['current_password', 'كلمة المرور الحالية', 'current-password'], ['password', 'الجديدة (8 أحرف على الأقل)', 'new-password'], ['password_confirmation', 'أعد كتابة الجديدة', 'new-password']].map(([name, label, auto]) => (
            <label key={name} className="grid gap-1 text-sm font-bold">{label}<input name={name} type="password" autoComplete={auto} required minLength={name === 'current_password' ? 1 : 8} dir="ltr" className="h-12 rounded-xl border border-line px-3" /></label>
          ))}
          <Button type="submit" look="navy">حفظ كلمة المرور</Button>
        </form>
        {error && <Alert>{error}</Alert>}
        {waiting > 0 && <p className="rounded-xl bg-warn-soft p-3 text-sm font-semibold text-warn">على هذا الهاتف {waiting} زيارة لم تصل إلى الخادم. تبقى محفوظة وتُرسل عندما تدخل بالحساب نفسه.</p>}
        <Button look="danger" onClick={() => logout().then(() => nav('/', { replace: true }), (e: Error) => setError(`تعذّر الخروج. ${e.message}`))}>تسجيل الخروج</Button>
      </main>
    </>
  )
}
