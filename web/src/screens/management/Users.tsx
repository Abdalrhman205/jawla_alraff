import { CircleOff, Eye, EyeOff, KeyRound, Pencil, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Alert, Button, Chip, Empty, Loading, Sheet, TopBar } from '../../components/ui'
import { api } from '../../lib/api'
import { matches } from '../../lib/format'
import { useRemote } from '../../lib/remote'
import type { Me, Role, User } from '../../lib/types'
import { inputStyle } from '../supervisor/Reports'

const roles: { role: Role; one: string; many: string; above?: Role }[] = [
  { role: 'rep', one: 'مندوب', many: 'المندوبون', above: 'supervisor' },
  { role: 'supervisor', one: 'مشرف', many: 'المشرفون', above: 'manager' },
  { role: 'manager', one: 'مدير', many: 'المديرون', above: 'general_manager' },
  { role: 'general_manager', one: 'مدير عام', many: 'المديرون العامون' },
]
interface Form { id?: number; name: string; username: string; phone: string; role: Role; manager_id: number | ''; is_active: boolean; password: string }
const blank: Form = { name: '', username: '', phone: '', role: 'rep', manager_id: '', is_active: true, password: '' }

/** Twelve signs without the ones that look alike, so it can be read out over the phone. */
const randomPassword = () => { const signs = 'abcdefghjkmnpqrstuvwxyz23456789'; return [...crypto.getRandomValues(new Uint32Array(12))].map((n) => signs[n % signs.length]).join('') }

/** Accounts, by role. Everyone in management adds and corrects the accounts below their own; the server checks it again. */
export default function Users({ me }: { me: Me }) {
  const { data, error, reload } = useRemote<User[]>('users')
  const [query, setQuery] = useState('')
  const [form, setForm] = useState<Form>()
  const [problem, setProblem] = useState('')
  const [saved, setSaved] = useState('')
  const [shown, setShown] = useState(true)
  const [busy, setBusy] = useState(false)
  const mine = roles.slice(0, me.role === 'general_manager' ? 4 : roles.findIndex((r) => r.role === me.role))
  const open = (u?: User) => { setProblem(''); setSaved(''); setShown(true); setForm(u ? { id: u.id, name: u.name, username: u.username, phone: u.phone ?? '', role: u.role, manager_id: u.manager_id ?? '', is_active: u.is_active, password: '' } : { ...blank, manager_id: me.role === 'supervisor' ? me.id : '' }) }
  const above = form && roles.find((r) => r.role === form.role)!.above
  const bosses = above === me.role ? [me] : data?.filter((u) => u.role === above && (u.is_active || u.id === form?.manager_id)) ?? []
  const save = async () => {
    if (!form) return
    setBusy(true)
    setProblem('')
    try {
      const { id, password, ...rest } = form
      const body = { ...rest, name: rest.name.trim(), username: rest.username.trim(), phone: rest.phone.trim() || null, manager_id: above ? rest.manager_id || null : null, ...(password && { password }) }
      await api(id ? 'PUT' : 'POST', id ? `users/${id}` : 'users', body)
      await reload()
      setSaved(id ? `حُفظ حساب ${body.name}.` : `أُنشئ حساب ${body.name}. سلّم صاحبه اسم المستخدم وكلمة المرور، ويمكنه تغييرها من «حسابي».`)
      setForm(undefined)
    } catch (e) { setProblem((e as Error).message) }
    setBusy(false)
  }
  const found = data?.filter((u) => !query.trim() || matches(`${u.name} ${u.username} ${u.phone ?? ''}`, query))
  return (
    <>
      <TopBar title="الحسابات" sub={data && `${data.filter((u) => u.is_active).length} نشط، ${data.filter((u) => !u.is_active).length} موقوف`} />
      <main className="mx-auto grid max-w-5xl grid-cols-1 gap-3 p-4 pb-28">
        <div className="flex gap-2">
          <input type="search" aria-label="بحث في الحسابات" placeholder="ابحث بالاسم أو الهاتف" value={query} onChange={(e) => setQuery(e.target.value)} className={`${inputStyle} flex-1`} />
          <Button look="accent" className="shrink-0" onClick={() => open()}><UserPlus className="size-5" />حساب جديد</Button>
        </div>
        {error && <Alert>{error}</Alert>}
        {saved && <p role="status" className="rounded-xl bg-ok-soft p-3 text-sm font-bold text-ok">{saved}</p>}
        {me.role !== 'general_manager' && <p className="text-sm text-muted">{me.role === 'manager' ? 'تضيف هنا المشرفين الذين يتبعونك ومندوبيهم.' : 'تضيف هنا المندوبين الذين يتبعونك.'}</p>}
        {!found ? !error && <Loading /> : !found.length && <Empty>{query.trim() ? 'لا يوجد حساب بهذا البحث.' : 'لا توجد حسابات بعد. ابدأ بحساب جديد.'}</Empty>}
        {[...roles].reverse().map(({ role, many }) => {
          const list = found?.filter((u) => u.role === role) ?? []
          return list.length > 0 && <section key={role}>
            <h2 className="my-2 font-extrabold">{many} <span className="tnum text-muted">({list.length})</span></h2>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">{list.map((u) => (
              <li key={u.id}><button type="button" onClick={() => open(u)} className="flex h-full min-h-16 w-full items-center gap-3 rounded-2xl border border-line bg-white p-4 text-start hover:border-brand">
                <span className="min-w-0 flex-1"><b className="block truncate">{u.name}{u.id === me.id && ' (أنت)'}</b><span className="block truncate text-sm text-muted"><bdi>{u.username}</bdi>{u.manager && `، يتبع ${u.manager.name}`}</span>
                  {!u.is_active && <Chip tone="no" icon={<CircleOff />}>موقوف</Chip>}</span>
                <Pencil className="size-4 shrink-0 text-muted" />
              </button></li>
            ))}</ul>
          </section>
        })}
      </main>
      {form && <Sheet title={form.id ? 'تعديل الحساب' : 'حساب جديد'} onClose={() => setForm(undefined)}>
        <form autoComplete="off" className="grid grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); void save() }}>
          <label className="col-span-2 grid gap-1 text-sm font-bold">الاسم<input required maxLength={255} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputStyle} /></label>
          <label className="grid gap-1 text-sm font-bold">اسم المستخدم<input required maxLength={60} dir="ltr" autoCapitalize="none" autoComplete="off" pattern="[A-Za-z0-9_\-]+" title="حروف إنجليزية وأرقام فقط" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className={inputStyle} /></label>
          <label className="grid gap-1 text-sm font-bold">الهاتف<input type="tel" maxLength={30} dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputStyle} /></label>
          <label className={`grid gap-1 text-sm font-bold ${above ? '' : 'col-span-2'}`}>الدور<select value={form.role} disabled={form.id === me.id || mine.length === 1} onChange={(e) => setForm({ ...form, role: e.target.value as Role, manager_id: roles.find((r) => r.role === e.target.value)!.above === me.role ? me.id : '' })} className={inputStyle}>{mine.map((r) => <option key={r.role} value={r.role}>{r.one}</option>)}</select></label>
          {above && <label className="grid gap-1 text-sm font-bold">يتبع<select required value={form.manager_id} onChange={(e) => setForm({ ...form, manager_id: Number(e.target.value) || '' })} className={inputStyle}><option value="">اختر {roles.find((r) => r.role === above)!.one}</option>{bosses.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>}
          <div className="col-span-2 grid gap-1 text-sm font-bold"><label htmlFor="new-password">{form.id ? 'كلمة مرور جديدة (اتركها فارغة إن لم تتغير)' : 'كلمة المرور (8 أحرف على الأقل)'}</label>
            <span className="flex gap-2"><span className="relative min-w-0 flex-1"><input id="new-password" type={shown ? 'text' : 'password'} required={!form.id} minLength={8} dir="ltr" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={`${inputStyle} w-full pl-12`} /><button type="button" onClick={() => setShown(!shown)} aria-label={shown ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'} className="absolute inset-y-0 left-0 grid w-12 place-items-center text-muted">{shown ? <EyeOff className="size-5" /> : <Eye className="size-5" />}</button></span>
              <Button className="shrink-0" onClick={() => { setShown(true); setForm({ ...form, password: randomPassword() }) }}><KeyRound className="size-5" />توليد</Button></span>
            {form.id && form.password && <span className="font-normal text-muted">سيخرج صاحب الحساب من كل أجهزته ويدخل بالكلمة الجديدة.</span>}
          </div>
          {form.id && form.id !== me.id && <label className="col-span-2 flex min-h-11 items-center gap-3 font-bold"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="size-6 accent-brand" />الحساب نشط ويمكنه الدخول</label>}
          {problem && <div className="col-span-2"><Alert>{problem}</Alert></div>}
          <Button type="submit" look="accent" disabled={busy} className="col-span-2">{busy ? 'جارٍ الحفظ' : form.id ? 'حفظ التعديل' : 'إنشاء الحساب'}</Button>
        </form>
      </Sheet>}
    </>
  )
}
