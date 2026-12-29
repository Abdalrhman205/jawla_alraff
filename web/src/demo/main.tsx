import 'fake-indexeddb/auto'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import App from '../App'
import { setTransport } from '../lib/api'
import { startAutoSync, sync } from '../lib/sync'
import { setUrls } from '../lib/urls'
import * as server from './server'

setTransport(server.handle)
setUrls(server.productImage, server.photo)

function Demo() {
  const [offline, setOffline] = useState(false)
  const [message, setMessage] = useState('')
  const b = 'min-h-11 rounded-lg border border-navy/30 px-3 font-bold'
  return (
    <>
      <aside className="bg-gold-soft text-sm text-navy">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-4 py-2">
          <b className="me-auto">نسخة تجربة: لا تُحفظ البيانات بعد إغلاقها</b>
          <button type="button" className={b} aria-pressed={offline} onClick={() => { server.setOffline(!offline); setOffline(!offline); void sync() }}>{offline ? 'أعد الإنترنت' : 'اقطع الإنترنت'}</button>
          <button type="button" className={b} onClick={() => { setMessage(server.supervisorReturns()); void sync() }}>جرّب إرجاع المشرف</button>
          {message && <p role="status" className="w-full">{message}</p>}
        </div>
      </aside>
      <MemoryRouter><App demo /></MemoryRouter>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<Demo />)
startAutoSync()
