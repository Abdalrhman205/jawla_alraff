import { Check, CircleCheckBig, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Alert, Button, Loading, Sheet } from '../../components/ui'
import { api } from '../../lib/api'
import { reportCount } from '../../lib/format'
import { useRemote } from '../../lib/remote'
import { sync } from '../../lib/sync'
import type { Page, Visit, VisitRow } from '../../lib/types'

const reasons = ['صوّر الأصناف الناقصة.', 'تأكد من الكميات.', 'أكمل تاريخ الصلاحية.', 'أكمل حصر بقية الأصناف.']

/** Approve or return. Neither can be undone from here, so each asks once. */
export function Decide({ visit, onStale }: { visit: Visit; onStale: () => void }) {
  const [open, setOpen] = useState<'approve' | 'return'>()
  const [done, setDone] = useState<'approve' | 'return'>()
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (done) return <Done what={done} visit={visit} />
  const close = () => { setOpen(undefined); setError(''); setNote('') }
  const act = async () => {
    setBusy(true)
    setError('')
    try {
      await api('POST', `visits/${visit.id}/${open}`, { note: note.trim() || null })
      setDone(open)
      void sync()
    } catch (e) { setError((e as Error).message); onStale() }
    setBusy(false)
  }
  return (
    <>
      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:right-60">
        <div className="mx-auto flex max-w-3xl gap-2 p-3">
          <Button className="flex-1 px-2 whitespace-nowrap text-no" onClick={() => setOpen('return')}><RotateCcw className="size-5" />إرجاع بسبب</Button>
          <Button look="accent" className="flex-[1.4] px-2 whitespace-nowrap" onClick={() => setOpen('approve')}><Check className="size-5" />اعتماد التقرير</Button>
        </div>
      </footer>
      {open && <Sheet title={open === 'approve' ? 'اعتماد التقرير وإرساله إلى المدير؟' : `إرجاع التقرير إلى ${visit.rep.name}`} onClose={close}>
        <div className="grid gap-3">
          {open === 'return' && <div className="flex flex-wrap gap-2">{reasons.map((r) => <button key={r} type="button" onClick={() => setNote((n) => (n.includes(r) ? n : `${n.trim()} ${r}`.trim()))} className="min-h-11 rounded-full border border-line px-3 text-sm font-bold text-link">{r}</button>)}</div>}
          <label className="grid gap-1 text-sm font-bold">{open === 'approve' ? 'ملاحظة للمدير (اختياري)' : 'سبب الإرجاع'}<textarea rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className="rounded-xl border border-line p-3 font-normal" /></label>
          {error && <Alert>{error}</Alert>}
          <Button look={open === 'approve' ? 'accent' : 'danger'} disabled={busy || (open === 'return' && !note.trim())} onClick={act}>{open === 'approve' ? 'اعتماد وإرسال إلى المدير' : 'إرجاع إلى المندوب'}</Button>
        </div>
      </Sheet>}
    </>
  )
}

function Done({ what, visit }: { what: 'approve' | 'return'; visit: Visit }) {
  const nav = useNavigate()
  const { data, error } = useRemote<Page<VisitRow>>('visits?status=submitted')
  const next = data?.data.find((v) => v.id !== visit.id)
  const left = data?.data.some((v) => v.id === visit.id) ? data.total - 1 : data?.total ?? 0
  return (
    <main className="fixed inset-0 z-30 grid content-center justify-items-center gap-4 bg-ground p-6 text-center lg:right-60" aria-live="polite">
      <CircleCheckBig className="size-20 animate-pop text-ok" />
      <h1 className="text-2xl font-black">{what === 'approve' ? 'اعتُمد التقرير ووصل إلى المدير' : `أُرجع التقرير إلى ${visit.rep.name}`}</h1>
      <p className="text-muted">{visit.store.name}{data && `. ${left ? `بقي بانتظارك ${reportCount(left)}.` : 'لم يبق شيء بانتظارك.'}`}</p>
      {!data && !error && <Loading />}
      <div className="grid w-full max-w-sm gap-2">
        {next && <Button look="accent" onClick={() => nav(`/visit/${next.id}`, { replace: true })}>التقرير التالي: {next.store.name}</Button>}
        <Button onClick={() => nav('/', { replace: true })}>الرئيسية</Button>
      </div>
    </main>
  )
}
