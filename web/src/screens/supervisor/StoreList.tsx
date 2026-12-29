import { CircleCheckBig } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Alert, Button, TopBar } from '../../components/ui'
import { api } from '../../lib/api'
import { parseStores, storeCount } from '../../lib/format'
import { useRemote } from '../../lib/remote'
import type { Company, Overview } from '../../lib/types'
import { AssignFields, emptyPlan, planProblem, type Plan } from './AssignFields'

/** Many stores for one rep at once, pasted from Excel or typed one per line. */
export default function StoreList() {
  const nav = useNavigate()
  const { data: team } = useRemote<Overview>('overview')
  const { data: companies } = useRemote<Company[]>('products')
  const [text, setText] = useState('')
  const [plan, setPlan] = useState<Plan>(emptyPlan)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ added: string[]; skipped: string[] }>()
  const stores = parseStores(text)
  const save = async () => {
    const bad = !stores.length ? 'اكتب اسم محل واحد على الأقل.' : stores.length > 200 ? 'أضف 200 محل على الأكثر في المرة الواحدة.' : planProblem(plan)
    if (bad) return setError(bad)
    setBusy(true)
    setError('')
    try { setResult(await api('POST', 'stores/bulk', { ...plan, stores })); setText('') } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  return (
    <>
      <TopBar title="إضافة عدة محلات" back="/stores" />
      <main className="mx-auto grid max-w-3xl gap-4 p-4 pb-28">
        {result && <section role="status" className="grid gap-3 rounded-2xl border border-ok/50 bg-white p-4">
          {result.added.length > 0 && <p className="flex items-center gap-2 font-bold text-ok"><CircleCheckBig className="shrink-0" />أُضيف: {storeCount(result.added.length)}</p>}
          {result.skipped.length > 0 && <p className="text-sm">موجود من قبل أو مكرر، فلم يُضف: {result.skipped.join('، ')}</p>}
          <Button onClick={() => nav('/stores')}>عرض المحلات</Button>
        </section>}
        <section className="grid gap-3 rounded-2xl border border-line bg-white p-4">
          <label className="grid gap-1 text-sm font-bold">المحلات، كل محل في سطر<textarea rows={7} value={text} onChange={(e) => { setText(e.target.value); setResult(undefined) }} placeholder={'سوق الشاطئ | طرابلس | 0910000000\nقرجي | طرابلس'} className="rounded-xl border border-line p-3 font-normal" /></label>
          <p className="text-sm text-muted">اسم المحل، ثم السوق والهاتف إن وُجدا وبينها علامة |. يمكنك أيضًا نسخ الأعمدة من Excel ولصقها.</p>
          {stores.length > 0 && <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-xl bg-ground px-3 text-sm">{stores.map((s, i) => <li key={i} className="flex flex-wrap gap-x-3 py-2"><b>{s.name}</b><span className="text-muted">{s.market}</span><span dir="ltr" className="text-muted">{s.phone}</span></li>)}</ul>}
        </section>
        <section className="rounded-2xl border border-line bg-white p-4"><h2 className="mb-3 font-extrabold">من يزورها؟</h2><AssignFields plan={plan} onChange={setPlan} reps={team?.reps} companies={companies} /></section>
        {error && <Alert>{error}</Alert>}
        <Button look="accent" disabled={busy} onClick={save}>{stores.length ? `إضافة ${storeCount(stores.length)}` : 'إضافة المحلات'}</Button>
      </main>
    </>
  )
}
