import { AlertTriangle, ArrowRight, Check, Hourglass, LoaderCircle, RotateCcw, WifiOff, X } from 'lucide-react'
import { createContext, useContext, useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import hijaz from '../assets/hijaz.png'
import nawras from '../assets/nawras.png'
import { sync, useSyncState } from '../lib/sync'
import { statusFor, waitsFor } from '../lib/format'
import type { Role, Status } from '../lib/types'

const styles = {
  accent: 'bg-accent text-white hover:bg-brand-deep',
  brand: 'bg-brand text-white hover:bg-brand-deep',
  line: 'border border-line bg-white text-ink hover:border-brand',
  danger: 'border border-no bg-white text-no hover:bg-no-soft',
}
export function Button({ look = 'line', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof styles }) {
  return <button type="button" {...props} className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 font-bold transition active:scale-[.98] disabled:opacity-50 ${styles[look]} ${className}`} />
}

const tones = { ok: 'bg-ok-soft text-ok', no: 'bg-no-soft text-no', warn: 'bg-warn-soft text-warn', brand: 'bg-brand/8 text-brand-deep' }
export function Chip({ tone, icon, children }: { tone: keyof typeof tones; icon: ReactNode; children: ReactNode }) {
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap [&>svg]:size-3.5 ${tones[tone]}`}>{icon}{children}</span>
}
/** Whose eyes the page is written for. */
export const RoleContext = createContext<Role>('rep')
export function StatusChip({ status }: { status: Status }) {
  const role = useContext(RoleContext)
  const text = statusFor(status, role)
  if (role !== 'rep') {
    if (status === waitsFor[role]) return <Chip tone="warn" icon={<Hourglass />}>{text}</Chip>
    if (status === 'returned') return <Chip tone="warn" icon={<RotateCcw />}>{text}</Chip>
    // Not there yet, as the general manager sees everyone's reports.
    if (role === 'general_manager' && status !== 'seen') return <Chip tone="brand" icon={<Hourglass />}>{text}</Chip>
  }
  return status === 'returned' ? <Chip tone="no" icon={<RotateCcw />}>{text}</Chip>
    : status === 'draft' ? <Chip tone="warn" icon={<LoaderCircle />}>{text}</Chip>
    : <Chip tone="ok" icon={<Check />}>{text}</Chip>
}

/** Appears only when the server cannot be reached. */
export function ConnectionBar() {
  const state = useSyncState()
  if (state !== 'offline' && state !== 'error') return null
  return (
    <div role="alert" className="sticky top-0 z-30 flex items-center justify-center gap-2 bg-no px-4 py-1 text-sm font-bold text-white">
      {state === 'offline' ? <WifiOff className="size-4" /> : <AlertTriangle className="size-4" />}
      {state === 'offline' ? 'لا يوجد اتصال بالإنترنت' : 'الخادم لا يستجيب'}
      <button type="button" onClick={() => void sync()} className="min-h-11 px-2 underline">أعد المحاولة</button>
    </div>
  )
}

export function Stats({ items }: { items: { label: string; value: ReactNode; note?: ReactNode; icon: ReactNode; tone?: string }[] }) {
  return (
    <dl className="relative z-10 mx-auto -mt-9 flex w-[calc(100%-2rem)] max-w-5xl divide-x divide-line rounded-2xl bg-white py-3 shadow-md shadow-brand/10">
      {items.map(({ label, value, note, icon, tone = 'text-brand-deep' }) => (
        <div key={label} className="flex flex-1 basis-0 flex-col items-center px-1 text-center">
          <dt className="order-last text-xs font-semibold text-muted">{label}</dt>
          <dd className="flex flex-col items-center"><span aria-hidden="true" className={`[&>svg]:size-5 ${tone}`}>{icon}</span><span className="tnum text-2xl leading-tight font-black text-ink">{value}</span></dd>
          {note && <dd className="tnum order-last text-xs text-muted">{note}</dd>}
        </div>
      ))}
    </dl>
  )
}

/** Both companies, on white because the Hijaz mark is drawn for it. Nawras, the parent group, comes first and larger. */
export const Logos = ({ className = '', size = 'h-28' }: { className?: string; size?: string }) => (
  <div className={`flex items-center justify-center gap-5 bg-white ${className}`}>
    <img src={nawras} alt="مجموعة النورس القابضة" className={size} />
    <span aria-hidden="true" className="h-1/2 min-h-10 w-px bg-line" />
    <img src={hijaz} alt="شركة الحجاز الدولية" className={`${size} max-h-[72%] w-auto object-contain`} />
  </div>
)

export function TopBar({ title, sub, back, children, end, tall, logo }: { tall?: boolean; logo?: boolean; title: string; sub?: ReactNode; back?: string; end?: ReactNode; children?: ReactNode }) {
  const nav = useNavigate()
  return (
    <header className="bg-brand pt-[env(safe-area-inset-top)] text-white">
      <div className={`mx-auto max-w-5xl px-4 pt-3 ${tall ? 'pb-14' : 'pb-4'}`}>
        <div className="flex items-center gap-2">
          {back && <button type="button" onClick={() => nav(back)} aria-label="رجوع" className="-ms-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10"><ArrowRight /></button>}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl leading-tight font-extrabold">{title}</h1>
            {sub && <p className="truncate text-sm text-white/90">{sub}</p>}
          </div>
          {logo && <img src={nawras} alt="مجموعة النورس القابضة" className="h-13 shrink-0 brightness-0 invert lg:hidden" />}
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
      className="mx-auto mt-auto mb-0 w-full max-w-lg rounded-t-3xl bg-white p-0 text-ink backdrop:bg-brand/60 sm:mb-auto sm:rounded-3xl">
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
