import { AlertTriangle, ArrowRight, Check, CloudOff, CloudUpload, LoaderCircle, LogIn, RotateCcw, X } from 'lucide-react'
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { sync, useSyncState } from '../lib/sync'
import { statusText } from '../lib/format'
import type { Status } from '../lib/types'

const styles = {
  gold: 'bg-gold text-navy hover:brightness-105',
  navy: 'bg-navy text-white hover:bg-navy-2',
  line: 'border border-line bg-white text-ink hover:border-navy',
  danger: 'border border-no bg-white text-no hover:bg-no-soft',
}
export function Button({ look = 'line', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof styles }) {
  return <button type="button" {...props} className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 font-bold transition active:scale-[.98] disabled:opacity-50 ${styles[look]} ${className}`} />
}

const tones = { ok: 'bg-ok-soft text-ok', no: 'bg-no-soft text-no', warn: 'bg-warn-soft text-warn', navy: 'bg-navy/8 text-navy' }
export function Chip({ tone, icon, children }: { tone: keyof typeof tones; icon: ReactNode; children: ReactNode }) {
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap [&>svg]:size-3.5 ${tones[tone]}`}>{icon}{children}</span>
}
export const StatusChip = ({ status }: { status: Status }) =>
  status === 'returned' ? <Chip tone="no" icon={<RotateCcw />}>{statusText.returned}</Chip>
  : status === 'draft' ? <Chip tone="warn" icon={<LoaderCircle />}>{statusText.draft}</Chip>
  : <Chip tone="ok" icon={<Check />}>{statusText[status]}</Chip>

/** Says in words whether the work has reached the server. */
export function SyncBadge({ waiting }: { waiting: number }) {
  const state = useSyncState()
  const nav = useNavigate()
  const [icon, text] =
    state === 'syncing' && waiting ? [<LoaderCircle className="animate-spin" />, 'جارٍ الحفظ على الخادم']
    : state === 'offline' ? [<CloudOff />, waiting ? 'محفوظ على الهاتف' : 'دون إنترنت']
    : state === 'auth' ? [<LogIn />, 'سجّل الدخول للمزامنة']
    : state === 'error' ? [<AlertTriangle />, 'تعذّرت المزامنة، أعد']
    : waiting ? [<CloudUpload />, 'بانتظار المزامنة'] : [<Check />, 'محفوظ على الخادم']
  return (
    <button type="button" onClick={() => (state === 'auth' ? nav('/login') : void sync())} aria-live="polite"
      className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/12 px-3 text-xs font-bold text-white [&>svg]:size-4">
      {icon}{text}
    </button>
  )
}

export function TopBar({ title, sub, back, children, end }: { title: string; sub?: ReactNode; back?: string; end?: ReactNode; children?: ReactNode }) {
  const nav = useNavigate()
  return (
    <header className="bg-navy pt-[env(safe-area-inset-top)] text-white">
      <div className="mx-auto max-w-5xl px-4 pt-3 pb-4">
        <div className="flex items-center gap-2">
          {back && <button type="button" onClick={() => nav(back)} aria-label="رجوع" className="-ms-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10"><ArrowRight /></button>}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl leading-tight font-extrabold">{title}</h1>
            {sub && <p className="truncate text-sm text-white/75">{sub}</p>}
          </div>
          {end}
        </div>
        {children}
      </div>
    </header>
  )
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()} aria-label={title}
      className="mx-auto mt-auto mb-0 w-full max-w-lg rounded-t-3xl bg-white p-0 text-ink backdrop:bg-navy/60 sm:mb-auto sm:rounded-3xl">
      <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">{title}</h2>
          <button type="button" onClick={() => ref.current?.close()} aria-label="إغلاق" className="grid size-11 place-items-center rounded-full hover:bg-ground"><X /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-2xl border border-dashed border-line bg-white p-6 text-center text-muted">{children}</p>
export const Alert = ({ children }: { children: ReactNode }) => <p role="alert" className="flex items-start gap-2 rounded-xl bg-no-soft p-3 text-sm font-semibold text-no"><AlertTriangle className="mt-0.5 size-4 shrink-0" /><span>{children}</span></p>
export const Loading = () => <div className="grid min-h-[60vh] place-items-center text-muted"><LoaderCircle className="size-8 animate-spin" aria-label="جارٍ التحميل" /></div>
