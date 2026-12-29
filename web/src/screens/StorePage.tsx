import { LoaderCircle, Phone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { AgainSheet } from '../components/AgainSheet'
import { StoreLocation } from '../components/Directions'
import { Alert, Button, Chip, Empty, Loading, StatusChip, TopBar } from '../components/ui'
import { api } from '../lib/api'
import { counted, startVisit, useDrafts, useSchedule } from '../lib/data'
import { db, getCache, setCache } from '../lib/db'
import { itemCount, longDate } from '../lib/format'
import { openForEditing } from '../lib/sync'
import type { Me, VisitRow } from '../lib/types'
import { Target } from './Home'

export default function StorePage({ me }: { me: Me }) {
  const nav = useNavigate()
  const { id } = useParams()
  const schedule = useSchedule()
  const drafts = useDrafts(me.id)
  const a = schedule?.find((x) => x.assignment_id === Number(id))
  const [rows, setRows] = useState<VisitRow[]>()
  const [note, setNote] = useState('')
  const [again, setAgain] = useState(false)
  const storeId = a?.store.id
  const companyId = a?.company.id

  useEffect(() => {
    if (!storeId) return
    let live = true
    const key = `history:${storeId}:${companyId}`
    void (async () => {
      const saved = await getCache<VisitRow[]>(key)
      if (live && saved) setRows(saved)
      try {
        const { data } = await api<{ data: VisitRow[] }>('GET', `visits?store_id=${storeId}&company_id=${companyId}`)
        if (live) { setRows(data); setNote('') }
        await setCache(key, data)
      } catch (e) {
        if (live) { setRows(saved ?? []); setNote(saved ? 'لا يوجد اتصال، وقد يكون هذا السجل قديمًا.' : (e as Error).message) }
      }
    })()
    return () => { live = false }
  }, [storeId, companyId])

  if (!schedule || !drafts) return <Loading />
  if (!a) return <><TopBar title="المحل" back="/" /><main className="p-4"><Empty>هذا المحل لم يعد معيّنًا لك.</Empty></main></>

  const mine = drafts.filter((d) => d.storeId === a.store.id && d.companyId === a.company.id && (counted(d) > 0 || d.submit))
  const local = new Set(mine.map((d) => d.id))
  const open = async (v: VisitRow) => {
    if (v.status !== 'draft' && v.status !== 'returned') return nav(`/visit/${v.id}`)
    try {
      // The server may have closed this visit since the list was saved.
      if (!(await db.drafts.get(v.id))) await openForEditing(v.id, me.id)
      nav(`/count/${v.id}`)
    } catch (e) { setNote((e as Error).message) }
  }

  return (
    <>
      <TopBar title={a.store.name} sub={`${a.store.market ? a.store.market + ' · ' : ''}${a.company.name}`} back="/" />
      <main className="mx-auto grid max-w-2xl gap-4 p-4 pb-28">
        <section className="grid gap-4 rounded-2xl border border-line bg-white p-4">
          {a.store.phone && <a href={`tel:${a.store.phone}`} className="flex min-h-11 items-center gap-2 font-bold text-link"><Phone className="size-5" /><span dir="ltr">{a.store.phone}</span>{a.store.contact_name && <span className="font-normal text-muted">{a.store.contact_name}</span>}</a>}
          <Target done={a.sent_this_month} target={a.monthly_target} />
          <Button look="accent" onClick={async () => (a.today.some((v) => !['draft', 'returned'].includes(v.status)) ? setAgain(true) : nav(`/count/${await startVisit(a, me)}`))}>ابدأ زيارة</Button>
        </section>
        <StoreLocation store={a.store} />
        {again && <AgainSheet a={a} me={me} onClose={() => setAgain(false)} />}
        <h2 className="text-lg font-extrabold">سجل الزيارات</h2>
        {note && <Alert>{note}</Alert>}
        <ul className="grid gap-2">
          {mine.map((d) => <Row key={d.id} date={d.visitedOn} count={counted(d)} onClick={() => nav(`/${d.submit ? 'review' : 'count'}/${d.id}`)}>{d.submit ? <Chip tone="brand" icon={<LoaderCircle className="animate-spin" />}>جارٍ الإرسال</Chip> : <StatusChip status={d.returnReason !== null ? 'returned' : 'draft'} />}</Row>)}
          {rows?.filter((v) => !local.has(v.id)).map((v) => <Row key={v.id} date={v.visited_on} count={v.items_count} onClick={() => open(v)}><StatusChip status={v.status} /></Row>)}
        </ul>
        {!rows ? <Loading /> : !rows.length && !mine.length && !note && <Empty>لم تزر هذا المحل بعد.</Empty>}
      </main>
    </>
  )
}

const Row = ({ date, count, onClick, children }: { date: string; count: number; onClick: () => void; children: React.ReactNode }) => (
  <li><button type="button" onClick={onClick} className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4 text-start hover:border-brand">
    <span><b className="block">{longDate(date)}</b><span className="text-sm text-muted">{itemCount(count)}</span></span>{children}
  </button></li>
)
