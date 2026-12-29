import { CalendarPlus, PencilLine } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { startVisit } from '../lib/data'
import { reopen } from '../lib/sync'
import type { Assignment, Me } from '../lib/types'
import { Alert, Sheet } from './ui'

/** The store was already visited today: go on with that visit, or count a new one. */
export function AgainSheet({ a, me, onClose }: { a: Assignment; me: Me; onClose: () => void }) {
  const nav = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const same = a.today.find((v) => v.status === 'submitted')
  const go = async (work: () => Promise<string>) => {
    setBusy(true)
    try { nav(`/count/${await work()}`) } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  const option = 'flex w-full items-center gap-4 rounded-2xl border-2 p-4 text-start disabled:opacity-50'
  return (
    <Sheet title={`زرت ${a.store.name} اليوم`} onClose={onClose}>
      <div className="grid gap-3">
        {error && <Alert>{error}</Alert>}
        {same ? (
          <button type="button" disabled={busy} className={`${option} border-accent bg-accent-soft`} onClick={() => go(async () => { await reopen(same.id, me.id); return same.id })}>
            <PencilLine className="size-7 shrink-0" />
            <span><b className="block text-lg">أكمل الزيارة نفسها</b><span className="text-sm">تعدّل تقرير اليوم وترسله من جديد. يبقى العدد {a.sent_this_month} من {a.monthly_target}.</span></span>
          </button>
        ) : <p className="rounded-2xl bg-ground p-4 text-sm">راجع المشرف تقرير اليوم واعتمده، فلا يمكن تعديله.</p>}
        <button type="button" disabled={busy} className={`${option} border-line`} onClick={() => go(() => startVisit(a, me))}>
          <CalendarPlus className="size-7 shrink-0 text-brand" />
          <span><b className="block text-lg">زيارة جديدة</b><span className="text-sm text-muted">تقرير جديد يُحسب عند إرساله: {a.sent_this_month + 1} من {a.monthly_target}.</span></span>
        </button>
      </div>
    </Sheet>
  )
}
