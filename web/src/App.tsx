import { Bell, CalendarCheck, CalendarDays, Map as MapIcon, UserRound } from 'lucide-react'
import { lazy, Suspense, useEffect } from 'react'
import { Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router'
import { ConnectionBar, Empty, Loading } from './components/ui'
import { useMe } from './lib/data'
import { useSyncState } from './lib/sync'
import Account from './screens/Account'
import Count from './screens/Count'
import Home from './screens/Home'
import Login from './screens/Login'
import Notices from './screens/Notices'
import Report from './screens/Report'
import Review from './screens/Review'
import StorePage from './screens/StorePage'
import Week from './screens/Week'

const MapPage = lazy(() => import('./screens/MapPage'))

export default function App({ demo }: { demo?: boolean }) {
  const me = useMe()
  const session = useSyncState()
  const { pathname } = useLocation()
  useEffect(() => { scrollTo(0, 0) }, [pathname])
  if (me === undefined) return <Loading />
  // No redirect here: right after signing in, the stored account arrives a moment later than the navigation.
  if (!me || session === 'auth') return <Login demo={demo} />
  const rep = me.role === 'rep'
  return (
    <>
    <ConnectionBar />
    <Routes>
      <Route element={<Tabs unread={me.unread_notifications} rep={rep} />}>
        <Route path="/" element={rep ? <Home me={me} /> : <main className="mx-auto max-w-md p-4 pt-20"><Empty>واجهة {me.role_label} تأتي في مرحلة لاحقة.</Empty></main>} />
        {rep && <Route path="/store/:id" element={<StorePage me={me} />} />}
        {rep && <Route path="/week" element={<Week />} />}
        {rep && <Route path="/map" element={<Suspense fallback={<Loading />}><MapPage /></Suspense>} />}
        {rep && <Route path="/notices" element={<Notices me={me} />} />}
        <Route path="/visit/:id" element={<Report />} />
        <Route path="/account" element={<Account me={me} />} />
      </Route>
      {rep && <Route path="/count/:id" element={<Count me={me} />} />}
      {rep && <Route path="/review/:id" element={<Review me={me} />} />}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  )
}

function Tabs({ unread, rep }: { unread: number; rep: boolean }) {
  const tabs = [{ to: '/', text: 'زياراتي', icon: CalendarCheck }, ...(rep ? [{ to: '/week', text: 'أسبوعي', icon: CalendarDays }, { to: '/map', text: 'الخريطة', icon: MapIcon }, { to: '/notices', text: 'الإشعارات', icon: Bell }] : []), { to: '/account', text: 'حسابي', icon: UserRound }]
  return (
    <>
      <Outlet />
      <nav aria-label="التنقل" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-md">
          {tabs.map(({ to, text, icon: Icon }) => (
            <NavLink key={to} to={to} end className={({ isActive }) => `relative flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-bold ${isActive ? 'text-brand-deep before:absolute before:top-0 before:h-1 before:w-10 before:rounded-b-full before:bg-accent' : 'text-muted'}`}>
              <span className="relative"><Icon className="size-6" />{to === '/notices' && unread > 0 && <span className="tnum absolute -top-1.5 -right-2.5 grid min-w-5 place-items-center rounded-full bg-no px-1 text-[11px] text-white">{unread}</span>}</span>{text}
            </NavLink>
          ))}
        </div>
      </nav>
    </>
  )
}
