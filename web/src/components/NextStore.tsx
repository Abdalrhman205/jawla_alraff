import { useNavigate } from 'react-router'
import { useSchedule } from '../lib/data'
import { Button } from './ui'

/** After sending: today's next store that is still waiting. */
export function NextStore({ after }: { after?: number }) {
  const nav = useNavigate()
  const next = useSchedule()?.find((a) => a.due_today && a.store.id !== after && !a.today.some((v) => v.status !== 'draft' && v.status !== 'returned'))
  if (!next) return <p className="font-bold text-ok">أكملت محلات اليوم.</p>
  return (
    <section className="grid w-full gap-3 rounded-2xl border border-line bg-white p-4 text-start">
      <div><p className="text-sm text-muted">المحل التالي</p><b className="text-lg">{next.store.name}</b>{next.store.market && <span className="block text-sm text-muted">{next.store.market}</span>}</div>
      <Button look="accent" onClick={() => nav(`/store/${next.assignment_id}`)}>افتح المحل</Button>
    </section>
  )
}
