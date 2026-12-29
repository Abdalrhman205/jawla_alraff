import { Check, CircleCheckBig, Eye, RotateCcw, Send } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Alert, Button, Loading, Sheet } from '../../components/ui'
import { api } from '../../lib/api'
import { reportCount, waitsFor } from '../../lib/format'
import { useRemote } from '../../lib/remote'
import { sync } from '../../lib/sync'
import type { Page, Role, Visit, VisitRow } from '../../lib/types'

const reasons = ['صوّر الأصناف الناقصة.', 'تأكد من الكميات.', 'أكمل تاريخ الصلاحية.', 'أكمل حصر بقية الأصناف.']

type Action = 'approve' | 'return' | 'raise' | 'seen'
const words: Record<Action, { button: string; title: string; note: string; send: string; done: string }> = {
  approve: { button: 'اعتماد التقرير', title: 'اعتماد التقرير وإرساله إلى المدير؟', note: 'ملاحظة للمدير (اختياري)', send: 'اعتماد وإرسال إلى المدير', done: 'اعتُمد التقرير ووصل إلى المدير' },
  return: { button: 'إرجاع بسبب', title: 'إرجاع التقرير إلى المندوب', note: 'سبب الإرجاع', send: 'إرجاع إلى المندوب', done: 'أُرجع التقرير إلى المندوب' },
  raise: { button: 'رفع إلى المدير العام', title: 'رفع التقرير إلى المدير العام؟', note: 'تعليقك للمدير العام (اختياري)', send: 'رفع التقرير', done: 'وصل التقرير إلى المدير العام' },
  seen: { button: 'تم الاطلاع', title: '', note: '', send: '', done: 'سُجّل اطلاعك على التقرير' },
}
const mainAction: Partial<Record<Role, Action>> = { supervisor: 'approve', manager: 'raise', general_manager: 'seen' }

/** Moves the report on. Steps that reach someone else cannot be undone from here, so each asks once and takes a comment. */
export function Decide({ visit, role, onStale }: { visit: Visit; role: Role; onStale: () => void }) {
  const main = mainAction[role]!
  const [open, setOpen] = useState<Action>()
  const [done, setDone] = useState<Action>()
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (done) return <Done text={words[done].done} role={role} visit={visit} />
  const close = () => { setOpen(undefined); setError(''); setNote('') }
  const act = async (action: Action) => {
    setBusy(true)
    setError('')
    try {
      await api('POST', `visits/${visit.id}/${action}`, action === 'seen' ? undefined : { note: note.trim() || null })
      setDone(action)
      void sync()
    } catch (e) { setError((e as Error).message); onStale() }
    setBusy(false)
  }
  return (
    <>
      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:right-60">
        <div className="mx-auto flex max-w-3xl flex-wrap gap-2 p-3">
          {error && !open && <div className="w-full"><Alert>{error}</Alert></div>}
          {role === 'supervisor' && <Button className="flex-1 px-2 whitespace-nowrap text-no" onClick={() => setOpen('return')}><RotateCcw className="size-5" />{words.return.button}</Button>}
          <Button look="accent" disabled={busy} className="flex-[1.4] px-2 whitespace-nowrap" onClick={() => (main === 'seen' ? void act(main) : setOpen(main))}>{main === 'raise' ? <Send className="size-5 -scale-x-100" /> : main === 'seen' ? <Eye className="size-5" /> : <Check className="size-5" />}{words[main].button}</Button>
        </div>
      </footer>
      {open && <Sheet title={words[open].title} onClose={close}>
        <div className="grid gap-3">
          {open === 'return' && <div className="flex flex-wrap gap-2">{reasons.map((r) => <button key={r} type="button" onClick={() => setNote((n) => (n.includes(r) ? n : `${n.trim()} ${r}`.trim()))} className="min-h-11 rounded-full border border-line px-3 text-sm font-bold text-link">{r}</button>)}</div>}
          <label className="grid gap-1 text-sm font-bold">{words[open].note}<textarea rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className="rounded-xl border border-line p-3 font-normal" /></label>
          {error && <Alert>{error}</Alert>}
          <Button look={open === 'return' ? 'danger' : 'accent'} disabled={busy || (open === 'return' && !note.trim())} onClick={() => act(open)}>{words[open].send}</Button>
        </div>
      </Sheet>}
    </>
  )
}

function Done({ text, role, visit }: { text: string; role: Role; visit: Visit }) {
  const nav = useNavigate()
  const { data, error } = useRemote<Page<VisitRow>>(`visits?status=${waitsFor[role]}`)
  const next = data?.data.find((v) => v.id !== visit.id)
  const left = data?.data.some((v) => v.id === visit.id) ? data.total - 1 : data?.total ?? 0
  return (
    <main className="fixed inset-0 z-30 grid content-center justify-items-center gap-4 bg-ground p-6 text-center lg:right-60" aria-live="polite">
      <CircleCheckBig className="size-20 animate-pop text-ok" />
      <h1 className="text-2xl font-black">{text}</h1>
      <p className="text-muted">{visit.store.name}{data && `. ${left ? `بقي بانتظارك ${reportCount(left)}.` : 'لم يبق شيء بانتظارك.'}`}</p>
      {!data && !error && <Loading />}
      <div className="grid w-full max-w-sm gap-2">
        {next && <Button look="accent" onClick={() => nav(`/visit/${next.id}`, { replace: true })}>التقرير التالي: {next.store.name}</Button>}
        <Button onClick={() => nav('/', { replace: true })}>الرئيسية</Button>
      </div>
    </main>
  )
}
