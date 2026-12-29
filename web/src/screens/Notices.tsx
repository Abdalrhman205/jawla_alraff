import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { Empty, Loading, TopBar } from '../components/ui'
import { api } from '../lib/api'
import { useNotices } from '../lib/data'
import { dateTime } from '../lib/format'
import { openForEditing, refresh } from '../lib/sync'
import type { Me } from '../lib/types'

export default function Notices({ me }: { me: Me }) {
  const nav = useNavigate()
  const notices = useNotices()
  const unread = me.unread_notifications
  useEffect(() => { if (unread) void api('POST', 'notifications/read').then(refresh).catch(() => {}) }, [unread])
  const open = (id: string | null) => {
    if (!id) return nav('/')
    if (me.role !== 'rep') return nav(`/visit/${id}`)
    void openForEditing(id, me.id).then(() => nav(`/count/${id}`), () => nav(`/visit/${id}`))
  }
  if (notices === undefined) return <Loading />
  return (
    <>
      <TopBar title="الإشعارات" />
      <main className="mx-auto grid max-w-2xl gap-2 p-4 pb-28">
        {!notices?.length && <Empty>لا توجد إشعارات. {me.role === 'rep' ? 'سيصلك إشعار هنا عندما يُرجع المشرف تقريرًا.' : 'سيصلك إشعار هنا عند وصول تقرير جديد.'}</Empty>}
        {notices?.map((n) => (
          <button key={n.id} type="button" onClick={() => open(n.data.visit_id)} className="rounded-2xl border border-line bg-white p-4 text-start hover:border-brand">
            <b className="block">{n.data.message}</b>{n.data.note && <span className="block">{n.data.note}</span>}<span className="block text-sm text-muted">{dateTime(n.created_at)}</span>
          </button>
        ))}
      </main>
    </>
  )
}
