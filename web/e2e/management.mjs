// The manager's and the general manager's work against a real local server seeded with DemoSeeder. Run: node e2e/management.mjs [screenshot folder]
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
const { chromium, devices } = createRequire(import.meta.url)('playwright')

const base = process.env.APP_URL ?? 'http://localhost:8000'
const shots = process.argv[2]
const password = readFileSync(new URL('../../server/database/seeders/DemoSeeder.php', import.meta.url), 'utf8').match(/'password' => '([^']+)'/)[1]
const photo = readFileSync(new URL('../../server/public/images/products/p2622.jpg', import.meta.url))
const browser = await chromium.launch()
const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'ar' })
const page = await ctx.newPage()
page.setDefaultTimeout(10000)
process.on('uncaughtException', async (e) => { console.error(e.message.slice(0, 600)); if (shots) { await page.screenshot({ path: `${shots}/failed.png` }); console.error(page.url(), (await page.locator('body').innerText()).slice(0, 400)) } process.exit(1) })
const problems = []
page.on('pageerror', (e) => problems.push(e.message))
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && problems.push(m.text()))
let i = 0
const shot = async (name) => {
  await page.waitForTimeout(350)
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.ok(wide <= 0, `${name}: page is ${wide}px too wide`)
  if (shots) await page.screenshot({ path: `${shots}/${String(++i).padStart(2, '0')}-${name}.png` })
}
const step = (t) => console.log('✓', t)

async function as(username) {
  const c = await browser.newContext()
  const call = async (method, path, data, multipart) => {
    const xsrf = (await c.cookies(base)).find((k) => k.name === 'XSRF-TOKEN')?.value
    const r = await c.request.fetch(`${base}${path}`, { method, data, multipart, headers: { Accept: 'application/json', Referer: base, ...(xsrf && { 'X-XSRF-TOKEN': decodeURIComponent(xsrf) }) } })
    assert.ok(r.ok(), `${method} ${path}: ${r.status()} ${(await r.text()).slice(0, 300)}`)
    return r.status() === 204 ? null : r.json().catch(() => null)
  }
  await call('GET', '/sanctum/csrf-cookie')
  await call('POST', '/api/login', { username, password })
  return call
}
const now = new Date()
const ymd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
const rep = await as('rep1')
const gm = await as('gm1')
const users = await gm('GET', '/api/users')
const id = (username) => users.find((u) => u.username === username).id
const schedule = await rep('GET', '/api/schedule')
const items = (await rep('GET', '/api/products'))[0].categories[0].products
async function report(store, extra = {}) {
  const a = schedule.find((x) => x.store.name === store)
  const id = randomUUID()
  await rep('PUT', `/api/visits/${id}`, { store_id: a.store.id, company_id: a.company.id, visited_on: ymd, items: [
    { product_id: items[0].id, is_available: true, box_qty: 6, expires: ymd.slice(0, 7) }, { product_id: items[1].id, is_available: false }, { product_id: items[2].id, is_available: true, box_qty: 3 }], ...extra })
  await rep('POST', `/api/visits/${id}/photos`, undefined, { id: randomUUID(), product_id: String(items[0].id), photo: { name: 'a.jpg', mimeType: 'image/jpeg', buffer: photo } })
  await rep('POST', `/api/visits/${id}/submit`)
  return id
}
const first = await report('جهاد مول')
const second = await report('مماش')

const signIn = async (username) => {
  await page.goto(`${base}/app/`)
  await page.getByLabel('اسم المستخدم').fill(username)
  await page.locator('#password').fill(password)
  await page.getByRole('button', { name: 'دخول', exact: true }).click()
}
const signOut = async () => {
  await page.getByRole('link', { name: 'حسابي' }).click()
  await page.getByRole('button', { name: 'تسجيل الخروج' }).click()
  await page.getByLabel('اسم المستخدم').waitFor()
}
const file = async (name, start) => {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()])
  assert.ok(readFileSync(await d.path()).subarray(0, 4).toString('latin1').startsWith(start), `${name} is not the right kind of file`)
  return d.suggestedFilename()
}
const supervisor = await as('sup1')
await supervisor('POST', `/api/visits/${first}/approve`, { note: 'راجعت الكميات بالهاتف.' })

await signIn('mgr1')
await page.getByRole('button', { name: /جهاد مول/ }).first().waitFor()
assert.equal(await page.getByRole('button', { name: /مماش.*بانتظارك/ }).count(), 0, 'a report the supervisor has not approved is not listed')
await page.getByText('2 من 28', { exact: true }).first().waitFor()
await page.getByText('ناقص في 1 من محل واحد').waitFor()
await shot('manager')
await page.getByRole('button', { name: /جهاد مول.*بانتظارك/ }).click()
await page.getByText('راجعت الكميات بالهاتف.').first().waitFor()
assert.equal(await page.getByRole('button', { name: 'إرجاع بسبب' }).count(), 0, 'only the supervisor returns a report')
await shot('manager-report')
await page.getByRole('button', { name: 'رفع إلى المدير العام' }).click()
await page.getByLabel(/تعليقك للمدير العام/).fill('يرجى متابعة الكمية مع المورد.')
await shot('raise')
await page.getByRole('button', { name: 'رفع التقرير' }).click()
await page.getByText('وصل التقرير إلى المدير العام').waitFor()
await page.getByText('لم يبق شيء بانتظارك').waitFor()
await shot('raised')
step('the manager reads the supervisor note, comments and raises the report')

await page.getByRole('button', { name: 'الرئيسية' }).click()
await page.getByText('رفعت كل التقارير').waitFor()
assert.match(await file('تنزيل Excel', 'PK'), /^jawla-\d{4}-\d\d\.xlsx$/)
assert.match(await file('تنزيل PDF', '%PDF'), /\.pdf$/)
await page.getByLabel('الشهر').selectOption({ index: 1 })
await page.getByText('لا توجد زيارات مرسلة في هذا الشهر.').waitFor()
await page.getByLabel('الشهر').selectOption({ index: 0 })
await page.getByRole('link', { name: 'الصلاحية', exact: true }).click()
await page.getByText('الأقرب انتهاءً أولًا').waitFor()
await shot('expiry')
await page.getByRole('link', { name: 'الحسابات' }).click()
await page.getByRole('button', { name: 'حساب جديد' }).click()
assert.deepEqual(await page.getByLabel('الدور').locator('option').allInnerTexts(), ['مندوب', 'مشرف'])
await page.getByLabel('الاسم', { exact: true }).fill('مشرف المدير')
await page.getByLabel('اسم المستخدم').fill('sup5')
await page.getByLabel('الدور').selectOption('supervisor')
await page.getByRole('button', { name: 'توليد' }).click()
await page.getByRole('button', { name: 'إنشاء الحساب' }).click()
await page.getByText('أُنشئ حساب مشرف المدير').waitFor()
await shot('manager-accounts')
await signOut()
await signIn('sup1')
await page.getByRole('link', { name: 'حسابات المندوبين' }).click()
await page.getByRole('button', { name: 'حساب جديد' }).click()
await page.getByLabel('الاسم', { exact: true }).fill('مندوب المشرف')
await page.getByLabel('اسم المستخدم').fill('rep5')
await page.getByRole('button', { name: 'توليد' }).click()
await shot('supervisor-new-rep')
await page.getByRole('button', { name: 'إنشاء الحساب' }).click()
await page.getByText('أُنشئ حساب مندوب المشرف').waitFor()
const added = await gm('GET', '/api/users')
assert.equal(added.find((u) => u.username === 'sup5').manager_id, id('mgr1'))
assert.equal(added.find((u) => u.username === 'rep5').manager_id, id('sup1'))
await signOut()
step('the manager adds a supervisor, and the supervisor adds a rep, each under themselves')
step('month filter, Excel and PDF work')

await signIn('gm1')
await page.getByRole('button', { name: /جهاد مول.*بانتظار اطلاعك/ }).click()
await page.getByText('يرجى متابعة الكمية مع المورد.').first().waitFor()
await shot('gm-report')
await page.getByRole('button', { name: 'تم الاطلاع' }).click()
await page.getByText('سُجّل اطلاعك على التقرير').waitFor()
assert.equal((await gm('GET', `/api/visits/${first}`)).status, 'seen')
const mine = (await rep('GET', `/api/visits/${first}`)).status_changes
assert.ok(mine.every((c) => !c.note), 'comments between managers are not sent to the rep')
await page.getByRole('button', { name: 'الرئيسية' }).click()
await page.getByText('اطّلعت على كل التقارير').waitFor()
await page.getByRole('link', { name: 'التقارير', exact: true }).click()
await page.getByRole('button', { name: 'لم تصلك بعد' }).click()
await page.getByRole('button', { name: /مماش.*عند المشرف/ }).waitFor()
await shot('gm-reports')
step('the general manager marks it seen, and also sees what has not arrived yet')

await page.getByRole('link', { name: 'الحسابات' }).click()
await page.getByRole('button', { name: 'حساب جديد' }).click()
await page.getByLabel('الاسم', { exact: true }).fill('مندوب الاختبار')
await page.getByLabel('اسم المستخدم').fill('rep1')
await page.getByLabel('يتبع').selectOption(String(id('sup1')))
await page.getByRole('button', { name: 'توليد' }).click()
await page.getByRole('button', { name: 'إنشاء الحساب' }).click()
await page.getByRole('alert').waitFor()
await shot('new-account')
await page.getByLabel('اسم المستخدم').fill('rep9')
const made = await page.locator('#new-password').inputValue()
assert.equal(made.length, 12)
await page.getByRole('button', { name: 'إنشاء الحساب' }).click()
await page.getByText('أُنشئ حساب مندوب الاختبار').waitFor()
await shot('accounts')
const fresh = await browser.newContext()
const enter = async () => {
  await fresh.request.get(`${base}/sanctum/csrf-cookie`)
  const xsrf = decodeURIComponent((await fresh.cookies(base)).find((k) => k.name === 'XSRF-TOKEN').value)
  return (await fresh.request.post(`${base}/api/login`, { data: { username: 'rep9', password: made }, headers: { Accept: 'application/json', Referer: base, 'X-XSRF-TOKEN': xsrf } })).status()
}
assert.equal(await enter(), 200, 'the new account signs in with the password shown')
await page.getByRole('button', { name: /مندوب الاختبار/ }).click()
await page.getByLabel('الحساب نشط ويمكنه الدخول').uncheck()
await page.getByRole('button', { name: 'حفظ التعديل' }).click()
await page.getByText('حُفظ حساب مندوب الاختبار.').waitFor()
assert.equal((await fresh.request.get(`${base}/api/me`, { headers: { Accept: 'application/json', Referer: base } })).status(), 401, 'a stopped account is signed out at once')
step('accounts are created, checked and stopped')

for (const [width, height] of [[320, 640], [1280, 800]]) {
  await page.setViewportSize({ width, height })
  for (const path of ['', 'reports?status=all', 'expiry', 'users', 'items']) {
    await page.goto(`${base}/app/${path}`)
    await page.locator('main li').first().waitFor()
    const small = await page.$$eval('button, a[href], select, input:not([type=checkbox]):not([hidden])', (els) => els.filter((e) => e.checkVisibility()).map((e) => [e.getBoundingClientRect(), e.getAttribute('aria-label') ?? e.innerText.slice(0, 30)]).filter(([r]) => r.width && (r.height < 43.5 || r.width < 43.5)).map(([r, t]) => `${t} ${Math.round(r.width)}x${Math.round(r.height)}`))
    assert.deepEqual(small, [], `${path || 'home'} at ${width}: targets under 44px`)
    await shot(`${width}-${path.split('?')[0] || 'home'}`)
  }
}
step('every page fits from 320 to 1280 pixels')

assert.deepEqual(problems, [])
console.log('all passed')
await browser.close()
