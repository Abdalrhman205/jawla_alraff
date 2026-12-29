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

const people = [['rep1', 'المندوب'], ['sup1', 'المشرف'], ['mgr1', 'المدير'], ['gm1', 'المدير العام']] as const

/** The same reports seen by all four: send one as the rep, then follow it up to the general manager. */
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
  return (
    <>
      <aside className="bg-accent-soft text-sm text-brand-deep">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-4 py-2">
          <b className="me-auto">نسخة تجربة ببيانات وهمية</b>
          <div role="group" aria-label="شاهد النظام بعين" className="flex flex-wrap gap-1">{people.map(([name, text]) => <button key={name} type="button" aria-pressed={as === name} className={`min-h-11 rounded-lg border px-3 font-bold ${as === name ? 'border-brand bg-brand text-white' : 'border-brand/30'}`} onClick={() => void change(name)}>{text}</button>)}</div>
        </div>
      </aside>
      <MemoryRouter key={round}><App demo={as} /></MemoryRouter>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<Demo />)
startAutoSync()
