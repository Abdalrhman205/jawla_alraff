import { dayNames, weekOrder } from '../../lib/format'
import type { Company, Overview } from '../../lib/types'
import { inputStyle } from './Reports'

export interface Plan { rep_id: number | ''; company_id: number | ''; weekdays: number[]; monthly_target: number }
export const emptyPlan: Plan = { rep_id: '', company_id: '', weekdays: [], monthly_target: 4 }
export const planProblem = (p: Plan) => (!p.rep_id ? 'اختر المندوب.' : !p.company_id ? 'اختر الشركة.' : !p.weekdays.length ? 'اختر يوم زيارة واحدًا على الأقل.' : !(p.monthly_target >= 1 && p.monthly_target <= 60) ? 'عدد الزيارات في الشهر من 1 إلى 60.' : '')

/** Who visits, for which company, on which days, and how often. */
export function AssignFields({ plan, onChange, reps, companies, fixedCompany }: { plan: Plan; onChange: (p: Plan) => void; reps?: Overview['reps']; companies?: Company[]; fixedCompany?: boolean }) {
  return (
    <div className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-bold">المندوب<select value={plan.rep_id} onChange={(e) => onChange({ ...plan, rep_id: Number(e.target.value) || '' })} className={inputStyle}><option value="">اختر المندوب</option>{reps?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        {!fixedCompany && <label className="grid gap-1 text-sm font-bold">أصناف شركة<select value={plan.company_id} onChange={(e) => onChange({ ...plan, company_id: Number(e.target.value) || '' })} className={inputStyle}><option value="">اختر الشركة</option>{companies?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-bold">أيام الزيارة</legend>
        <div className="flex flex-wrap gap-2">{weekOrder.map((d) => {
          const on = plan.weekdays.includes(d)
          return <button key={d} type="button" aria-pressed={on} onClick={() => onChange({ ...plan, weekdays: on ? plan.weekdays.filter((x) => x !== d) : [...plan.weekdays, d] })} className={`min-h-11 rounded-full border px-4 text-sm font-bold ${on ? 'border-brand bg-brand text-white' : 'border-line bg-white'}`}>{dayNames[d]}</button>
        })}</div>
      </fieldset>
      <label className="flex items-center justify-between gap-3 text-sm font-bold">الزيارات المطلوبة في الشهر<input type="number" inputMode="numeric" min={1} max={60} value={plan.monthly_target || ''} onChange={(e) => onChange({ ...plan, monthly_target: Number(e.target.value) })} className={`${inputStyle} w-24 text-center`} /></label>
    </div>
  )
}
