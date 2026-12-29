import 'fake-indexeddb/auto'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import App from '../App'
import { setTransport } from '../lib/api'
import { db } from '../lib/db'
import { login, logout, startAutoSync, sync } from '../lib/sync'
import { setUrls } from '../lib/urls'
import * as server from './server'

setTransport(server.handle)
setUrls(server.productImage, server.photo)
// A page inside a frame may not ask for the real place, so the example stands at an invented one.
Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: (found: (p: unknown) => void) => setTimeout(() => found({ coords: { latitude: 32.884, longitude: 13.165, accuracy: 12 } }), 500) } })

/** The same reports seen from both sides: send one as the rep, then decide on it as the supervisor. */
function Demo() {
  const [as, setAs] = useState('rep1')
  useEffect(() => server.onLogin(setAs), [])
  const [round, setRound] = useState(0)
  const change = async (username: string) => {
    if (await db.drafts.filter((d) => !!d.dirty).count()) await sync()
    await logout()
    await login(username, 'demo')
    setAs(username)
    setRound(round + 1)
    scrollTo(0, 0)
  }
  const other = as === 'rep1' ? 'sup1' : 'rep1'
  return (
    <>
      <aside className="bg-accent-soft text-sm text-brand-deep">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-4 py-2">
          <b className="me-auto">نسخة تجربة ببيانات وهمية</b>
          <button type="button" className="min-h-11 rounded-lg border border-brand/30 px-3 font-bold" onClick={() => void change(other)}>{other === 'sup1' ? 'انتقل إلى المشرف' : 'انتقل إلى المندوب'}</button>
        </div>
      </aside>
      <MemoryRouter key={round}><App demo={as} /></MemoryRouter>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<Demo />)
startAutoSync()
