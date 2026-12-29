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
// A page inside a frame may not ask for the real place, so the example stands at an invented one.
Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: (found: (p: unknown) => void) => setTimeout(() => found({ coords: { latitude: 32.884, longitude: 13.165, accuracy: 12 } }), 500) } })

function Demo() {
  const [message, setMessage] = useState('')
  const b = 'min-h-11 rounded-lg border border-brand/30 px-3 font-bold'
  return (
    <>
      <aside className="bg-accent-soft text-sm text-brand-deep">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-4 py-2">
          <b className="me-auto">نسخة تجربة ببيانات وهمية</b>
          <button type="button" className={b} onClick={() => { setMessage(server.supervisorReturns()); void sync() }}>مثال: المشرف يطلب تصحيح تقرير</button>
          {message && <p role="status" className="w-full">{message}</p>}
        </div>
      </aside>
      <MemoryRouter><App demo /></MemoryRouter>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<Demo />)
startAutoSync()
