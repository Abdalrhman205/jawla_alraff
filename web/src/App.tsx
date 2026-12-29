import { Bell, CalendarCheck, CalendarClock, CalendarDays, ClipboardCheck, House, Map as MapIcon, Package, Store, UserRound } from 'lucide-react'
import { lazy, Suspense, useEffect } from 'react'
import { Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router'
import { ConnectionBar, Empty, Loading } from './components/ui'
import { useMe } from './lib/data'
import { useSyncState } from './lib/sync'
import type { Me, Role } from './lib/types'
import Account from './screens/Account'
import Count from './screens/Count'
import Home from './screens/Home'
import Login from './screens/Login'
import Notices from './screens/Notices'
import Report from './screens/Report'
import Review from './screens/Review'
import StorePage from './screens/StorePage'
import Week from './screens/Week'
import Expiry from './screens/supervisor/Expiry'
import Items from './screens/supervisor/Items'
import Overview from './screens/supervisor/Overview'
import Reports from './screens/supervisor/Reports'
import { NewStore, StoreDetails } from './screens/supervisor/StoreEdit'
import StoreList from './screens/supervisor/StoreList'
import Stores from './screens/supervisor/Stores'

const MapPage = lazy(() => import('./screens/MapPage'))

export default function App({ demo }: { demo?: string }) {
  const me = useMe()
  const session = useSyncState()
  const { pathname, state } = useLocation()
  useEffect(() => { scrollTo(0, 0) }, [pathname])
  if (me === undefined) return <Loading />
  // No redirect here: right after signing in, the stored account arrives a moment later than the navigation.
  if (!me || session === 'auth') return <Login demo={demo} />
  const rep = me.role === 'rep'
  const supervisor = me.role === 'supervisor'
  return (
    <>
    <ConnectionBar />
    <Routes>
      <Route element={<Tabs me={me} />}>
        <Route path="/" element={rep ? <Home me={me} /> : supervisor ? <Overview me={me} /> : <main className="mx-auto max-w-md p-4 pt-20"><Empty>واجهة {me.role_label} تأتي في مرحلة لاحقة.</Empty></main>} />
        {rep && <Route path="/store/:id" element={<StorePage me={me} />} />}
        {rep && <Route path="/week" element={<Week />} />}
        {rep && <Route path="/map" element={<Suspense fallback={<Loading />}><MapPage /></Suspense>} />}
        {supervisor && <>
          <Route path="/reports" element={<Reports />} />
          <Route path="/stores" element={<Stores />} />
          <Route path="/stores/new" element={<NewStore />} />
          <Route path="/stores/list" element={<StoreList />} />
          <Route path="/stores/:id" element={<StoreDetails note={(state as { note?: string } | null)?.note} />} />
          <Route path="/expiry" element={<Expiry />} />
          <Route path="/items" element={<Items />} />
        </>}
        {(rep || supervisor) && <Route path="/notices" element={<Notices me={me} />} />}
        <Route path="/visit/:id" element={<Report key={pathname} me={me} />} />
        <Route path="/account" element={<Account me={me} />} />
      </Route>
      {rep && <Route path="/count/:id" element={<Count me={me} />} />}
      {rep && <Route path="/review/:id" element={<Review me={me} />} />}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  )
}

type Tab = { to: string; text: string; icon: typeof Bell; wideOnly?: boolean }
const account: Tab = { to: '/account', text: 'حسابي', icon: UserRound }
const notices: Tab = { to: '/notices', text: 'الإشعارات', icon: Bell }
const tabsOf: Partial<Record<Role, Tab[]>> = {
  rep: [{ to: '/', text: 'زياراتي', icon: CalendarCheck }, { to: '/week', text: 'أسبوعي', icon: CalendarDays }, { to: '/map', text: 'الخريطة', icon: MapIcon }, notices, account],
  // A phone has room for five. The other two are one tap away from the first screen.
  supervisor: [{ to: '/', text: 'الرئيسية', icon: House }, { to: '/reports', text: 'التقارير', icon: ClipboardCheck }, { to: '/stores', text: 'المحلات', icon: Store }, { to: '/expiry', text: 'الصلاحية', icon: CalendarClock }, { to: '/items', text: 'الأصناف', icon: Package, wideOnly: true }, { ...notices, wideOnly: true }, account],
}

/** Along the bottom of a phone. Management also gets a side menu on a wide screen. */
function Tabs({ me }: { me: Me }) {
  const tabs = tabsOf[me.role] ?? [{ to: '/', text: 'الرئيسية', icon: House }, account]
  const side = me.role !== 'rep'
  return (
    <>
      <div className={side ? 'lg:pr-60' : ''}><Outlet /></div>
      <nav aria-label="التنقل" className={`fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] ${side ? 'lg:top-0 lg:left-auto lg:w-60 lg:border-t-0 lg:border-l lg:p-3' : ''}`}>
        {side && <p className="mb-4 px-3 pt-2 text-2xl font-black text-brand-deep max-lg:hidden">جولة الرف</p>}
        <div className={`mx-auto flex max-w-md ${side ? 'lg:max-w-none lg:flex-col lg:gap-1' : ''}`}>
          {tabs.map(({ to, text, icon: Icon, wideOnly }) => (
            <NavLink key={to} to={to} end={to !== '/stores'} className={({ isActive }) => `relative flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-bold ${wideOnly ? 'max-lg:hidden' : ''} ${side ? 'lg:min-h-12 lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-3 lg:text-base' : ''} ${isActive ? `text-brand-deep before:absolute before:top-0 before:h-1 before:w-10 before:rounded-b-full before:bg-accent ${side ? 'lg:bg-ground lg:before:hidden' : ''}` : 'text-muted'}`}>
              <span className="relative"><Icon className="size-6" />{to === '/notices' && me.unread_notifications > 0 && <span className="tnum absolute -top-1.5 -right-2.5 grid min-w-5 place-items-center rounded-full bg-no px-1 text-[11px] text-white">{me.unread_notifications}</span>}</span>{text}
            </NavLink>
          ))}
        </div>
      </nav>
    </>
  )
}
