import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { startAutoSync } from './lib/sync'

/** Reached mainly when the browser forbids storage, for example in a private window. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  override render() {
    return this.state.failed
      ? <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 p-6 text-center"><h1 className="text-2xl font-black">تعذّر فتح التطبيق</h1><p>التطبيق يحتاج إلى الحفظ على الهاتف. افتحه في نافذة عادية لا خاصة، وتأكد من وجود مساحة، ثم أعد المحاولة. ما حصرته سابقًا لم يُحذف.</p><button type="button" onClick={() => location.reload()} className="min-h-12 rounded-xl bg-gold font-bold text-navy">إعادة المحاولة</button></main>
      : this.props.children
  }
}

createRoot(document.getElementById('root')!).render(<StrictMode><Guard><BrowserRouter basename="/app"><App /></BrowserRouter></Guard></StrictMode>)
startAutoSync()
// Asks the browser not to clear unsent visits when storage runs low.
void navigator.storage?.persist?.()
// A new version waits until every open copy is closed, so it never interrupts a count.
registerSW({ immediate: true })
