import { LocateFixed, Pencil, Phone, Plus } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { DirectionsLink } from '../../components/Directions'
import { Alert, Button, Empty, Loading, Sheet, TopBar } from '../../components/ui'
import { api } from '../../lib/api'
import { daysText } from '../../lib/format'
import { located, myPosition, parsePoint } from '../../lib/geo'
import { useRemote } from '../../lib/remote'
import type { Company, ManagedStore, Overview, Page, StoreAssignment, VisitRow } from '../../lib/types'
import { AssignFields, emptyPlan, planProblem, type Plan } from './AssignFields'
import { inputStyle, ReportRow } from './Reports'

const blank = { name: '', market: '', contact_name: '', phone: '', place: '' }
const formOf = (s: ManagedStore) => ({ name: s.name, market: s.market ?? '', contact_name: s.contact_name ?? '', phone: s.phone ?? '', place: located(s) ? `${s.latitude}, ${s.longitude}` : '' })

function StoreFields({ form, onChange }: { form: typeof blank; onChange: (f: typeof blank) => void }) {
  const [error, setError] = useState('')
  const field = (key: keyof typeof blank, label: string, more = {}) => <label className="grid gap-1 text-sm font-bold">{label}<input value={form[key]} maxLength={255} onChange={(e) => onChange({ ...form, [key]: e.target.value })} className={inputStyle} {...more} /></label>
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {field('name', 'اسم المحل', { required: true })}
      {field('market', 'السوق أو المنطقة')}
      {field('contact_name', 'المسؤول في المحل')}
      {field('phone', 'الهاتف', { type: 'tel', dir: 'ltr', maxLength: 30, className: `${inputStyle} text-right` })}
      <div className="grid gap-1 sm:col-span-2">
        {field('place', 'الموقع (اختياري)', { dir: 'ltr', maxLength: 1000, placeholder: '32.8872, 13.1913' })}
        <p className="text-sm text-muted">الصق الإحداثيات من خرائط Google، أو اتركه ليحفظه المندوب من داخل المحل.</p>
        {error && <Alert>{error}</Alert>}
        <Button className="justify-self-start" onClick={() => myPosition().then((p) => { onChange({ ...form, place: `${p.latitude.toFixed(6)}, ${p.longitude.toFixed(6)}` }); setError('') }, (e: Error) => setError(e.message))}><LocateFixed className="size-5" />أنا في المحل الآن</Button>
      </div>
    </div>
  )
}

/** Null when the place is written in a way that cannot be read. */
function body(form: typeof blank) {
  const point = form.place.trim() ? parsePoint(form.place) : { latitude: null, longitude: null }
  return point && { name: form.name.trim(), market: form.market.trim() || null, contact_name: form.contact_name.trim() || null, phone: form.phone.trim() || null, ...point }
}
const badPlace = 'لم أفهم الموقع. اكتبه هكذا: 32.8872, 13.1913'

export function NewStore() {
  const nav = useNavigate()
  const { data: team } = useRemote<Overview>('overview')
  const { data: companies } = useRemote<Company[]>('products')
  const [form, setForm] = useState(blank)
  const [plan, setPlan] = useState<Plan>(emptyPlan)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(e: FormEvent) {
    e.preventDefault()
    const data = body(form)
    const problem = !data ? badPlace : plan.rep_id ? planProblem(plan) : ''
    if (problem) return setError(problem)
    setBusy(true)
    setError('')
    let id: number | undefined
    try {
      id = (await api<{ id: number }>('POST', 'stores', data)).id
      if (plan.rep_id) await api('POST', `stores/${id}/assignments`, plan)
      nav(`/stores/${id}`, { replace: true })
    } catch (e) {
      // The store itself was added, so trying the whole form again would add it twice.
      if (id) return nav(`/stores/${id}`, { replace: true, state: { note: `أُضيف المحل، لكن لم يُعيَّن له مندوب: ${(e as Error).message}` } })
      setError((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <>
      <TopBar title="محل جديد" back="/stores" />
      <main className="mx-auto max-w-3xl p-4 pb-28">
        <form onSubmit={save} className="grid gap-4">
          <section className="rounded-2xl border border-line bg-white p-4"><StoreFields form={form} onChange={setForm} /></section>
          <section className="rounded-2xl border border-line bg-white p-4"><h2 className="mb-3 font-extrabold">من يزوره؟</h2><AssignFields plan={plan} onChange={setPlan} reps={team?.reps} companies={companies} /></section>
          {error && <Alert>{error}</Alert>}
          <Button type="submit" look="accent" disabled={busy}>{plan.rep_id ? 'حفظ المحل وتعيينه' : 'حفظ المحل بلا مندوب'}</Button>
        </form>
      </main>
    </>
  )
}

export function StoreDetails({ note }: { note?: string }) {
  const { id } = useParams()
  const { data, error, reload } = useRemote<ManagedStore[]>('stores')
  const { data: team } = useRemote<Overview>('overview')
  const { data: companies } = useRemote<Company[]>('products')
  const { data: visits } = useRemote<Page<VisitRow>>(`visits?store_id=${id}`)
  const [form, setForm] = useState<typeof blank>()
  const [plan, setPlan] = useState<Plan & { current?: StoreAssignment }>()
  const [ending, setEnding] = useState<StoreAssignment>()
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => setProblem(''), [form === undefined, plan === undefined, ending === undefined])
  const store = data?.find((s) => s.id === Number(id))
  if (!data) return error ? <main className="p-4"><Alert>{error}</Alert></main> : <Loading />
  if (!store) return <><TopBar title="المحل" back="/stores" /><main className="p-4"><Empty>{note ?? 'لم أجد هذا المحل. حدّث الصفحة إن أضفته الآن.'}</Empty></main></>

  const run = async (work: () => Promise<unknown>, close: () => void) => {
    setBusy(true)
    setProblem('')
    try { await work(); await reload(); close() } catch (e) { setProblem((e as Error).message) }
    setBusy(false)
  }
  const free = companies?.filter((c) => !store.assignments.some((a) => a.company_id === c.id))
  return (
    <>
      <TopBar title={store.name} sub={store.market ?? undefined} back="/stores" />
      <main className="mx-auto grid max-w-3xl gap-4 p-4 pb-28">
        {note && !store.assignments.length && <Alert>{note}</Alert>}
        {problem && !form && !plan && !ending && <Alert>{problem}</Alert>}
        {!store.is_active && <Alert>هذا المحل موقوف، ولا يظهر للمندوب.</Alert>}
        <section className="grid gap-3 rounded-2xl border border-line bg-white p-4">
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1">{store.contact_name && <b>{store.contact_name}</b>}{store.phone ? <a href={`tel:${store.phone}`} className="flex min-h-11 items-center gap-2 font-bold text-link"><Phone className="size-5" /><span dir="ltr">{store.phone}</span></a> : <span className="text-muted">بلا هاتف</span>}</p>
          <div className="flex flex-wrap gap-2">
            <Button className="flex-1" onClick={() => setForm(formOf(store))}><Pencil className="size-5" />تعديل البيانات</Button>
            <DirectionsLink store={store} text={located(store) ? 'الطريق' : 'ابحث عنه في الخرائط'} />
          </div>
        </section>
        <section className="grid gap-3 rounded-2xl border border-line bg-white p-4">
          <h2 className="font-extrabold">من يزوره؟</h2>
          {!store.assignments.length && <p className="text-sm text-muted">لا مندوب لهذا المحل، فلا يظهر في جدول أحد.</p>}
          {store.assignments.map((a) => (
            <div key={a.id} className="grid gap-2 border-t border-line pt-3">
              <p><b>{a.rep.name}</b> · {a.company.name}<span className="block text-sm text-muted">{daysText(a.weekdays)} · {a.monthly_target} زيارات في الشهر</span></p>
              <div className="flex gap-2"><Button className="flex-1" onClick={() => setPlan({ rep_id: a.rep_id, company_id: a.company_id, weekdays: a.weekdays, monthly_target: a.monthly_target, current: a })}>تغيير المندوب أو الأيام</Button><Button className="text-no" onClick={() => setEnding(a)}>إنهاء</Button></div>
            </div>
          ))}
          {!!free?.length && <Button onClick={() => setPlan({ ...emptyPlan, company_id: free.length === 1 ? free[0]!.id : '' })}><Plus className="size-5" />{store.assignments.length ? 'تعيين لشركة أخرى' : 'تعيين مندوب'}</Button>}
        </section>
        <section>
          <h2 className="mb-2 font-extrabold">زيارات المحل</h2>
          {!visits ? <Loading /> : visits.data.length ? <ul className="grid gap-2">{visits.data.map((v) => <ReportRow key={v.id} v={v} />)}</ul> : <Empty>لم تصل تقارير من هذا المحل بعد.</Empty>}
        </section>
        <Button className={store.is_active ? 'text-no' : ''} disabled={busy} onClick={() => run(() => api('PUT', `stores/${store.id}`, { name: store.name, is_active: !store.is_active }), () => {})}>{store.is_active ? 'إيقاف المحل مؤقتًا' : 'إعادة تشغيل المحل'}</Button>
      </main>
      {form && <Sheet title="تعديل بيانات المحل" onClose={() => setForm(undefined)}>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); const b = body(form); if (!b) return setProblem(badPlace); void run(() => api('PUT', `stores/${store.id}`, b), () => setForm(undefined)) }}>
          <StoreFields form={form} onChange={setForm} />{problem && <Alert>{problem}</Alert>}<Button type="submit" look="accent" disabled={busy}>حفظ</Button>
        </form>
      </Sheet>}
      {plan && <Sheet title={plan.current ? `${store.name}: ${plan.current.company.name}` : 'تعيين مندوب'} onClose={() => setPlan(undefined)}>
        <div className="grid gap-3">
          <AssignFields plan={plan} onChange={(p) => setPlan({ ...p, current: plan.current })} reps={team?.reps} companies={free} fixedCompany={!!plan.current} />
          {plan.current && plan.rep_id !== plan.current.rep_id && <p className="rounded-xl bg-warn-soft p-3 text-sm font-semibold text-warn">سينتقل المحل من {plan.current.rep.name}. تبقى تقاريره السابقة محفوظة.</p>}
          {problem && <Alert>{problem}</Alert>}
          <Button look="accent" disabled={busy} onClick={() => { const { current: _, ...p } = plan; const bad = planProblem(p); if (bad) return setProblem(bad); void run(() => api('POST', `stores/${store.id}/assignments`, p), () => setPlan(undefined)) }}>حفظ التعيين</Button>
        </div>
      </Sheet>}
      {ending && <Sheet title={`إنهاء تعيين ${ending.rep.name}؟`} onClose={() => setEnding(undefined)}>
        <p className="mb-4">لن يظهر {store.name} في جدوله لأصناف {ending.company.name}. تبقى تقاريره السابقة محفوظة.</p>
        {problem && <Alert>{problem}</Alert>}
        <div className="mt-3 grid grid-cols-2 gap-2"><Button onClick={() => setEnding(undefined)}>إبقاء</Button><Button look="danger" disabled={busy} onClick={() => run(() => api('DELETE', `assignments/${ending.id}`), () => setEnding(undefined))}>إنهاء التعيين</Button></div>
      </Sheet>}
    </>
  )
}
