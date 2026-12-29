import { expect, test } from 'vitest'
import { addMonths, statusFor, visitCount, daysText, parseStores, daysLeft, digits, expiryState, itemCount, matches, quantity } from './format'

test('expiry uses the last day of the month and a three month window', () => {
  const now = new Date(2026, 6, 28)
  expect(expiryState('2026-06', now)).toBe('expired')
  expect(expiryState('2026-07', now)).toBe('near')
  expect(expiryState('2026-09', now)).toBe('near')
  expect(expiryState('2026-10', now)).toBeNull()
  expect(expiryState('2026-10', new Date(2026, 6, 31))).toBe('near')
  expect(expiryState('2026-', now)).toBeNull()
  // 30 November plus three months is 28 February, not 2 March.
  expect(expiryState('2027-02', new Date(2026, 10, 30))).toBe('near')
  expect(expiryState('2027-03', new Date(2026, 10, 30))).toBeNull()
})
test('search ignores Arabic spelling variants and digit shapes', () => {
  expect(matches('شوكولاتة أصابع 50 جرام', 'شوكولاته اصابع ٥٠')).toBe(true)
  expect(matches('بسكويت روكي', 'روكي جبنة')).toBe(false)
  expect(digits('١٢a3')).toBe('123')
})
test('item count text', () => {
  expect([1, 2, 3, 10, 11, 64, 100].map(itemCount)).toEqual(['صنف واحد', 'صنفان', '3 أصناف', '10 أصناف', '11 صنفًا', '64 صنفًا', '100 صنف'])
})
test('quantity text', () => {
  expect(quantity(12, null)).toBe('12 علبة')
  expect(quantity('3', '2')).toBe('3 علبة و2 كرتون')
  expect(quantity(null, null)).toBe('')
})

test('days left counts to the last day of the month', () => {
  expect(daysLeft('2026-12', new Date(2026, 11, 29))).toBe('باقي يومان')
  expect(daysLeft('2027-01', new Date(2026, 11, 29))).toBe('باقي 33 يومًا')
  expect(daysLeft('2026-12', new Date(2026, 11, 31))).toBe('ينتهي اليوم')
  expect(daysLeft('2026-11', new Date(2026, 11, 1))).toBe('منتهي الصلاحية')
})

test('a pasted list of stores is read from lines or Excel columns', () => {
  expect(parseStores(' سوق أول | طرابلس | 091 \n\nسوق ثانٍ\tمصراتة\nثالث')).toEqual([
    { name: 'سوق أول', market: 'طرابلس', phone: '091' }, { name: 'سوق ثانٍ', market: 'مصراتة', phone: null }, { name: 'ثالث', market: null, phone: null },
  ])
})
test('visit days are named from Saturday', () => {
  expect(daysText([0, 1, 2, 3, 4, 6])).toBe('السبت إلى الخميس')
  expect(daysText([2, 6])).toBe('السبت، الثلاثاء')
})
test('a report waiting for someone says so to that person only', () => {
  expect(statusFor('approved', 'manager')).toBe('بانتظارك')
  expect(statusFor('approved', 'supervisor')).toBe('عند المدير')
  expect(statusFor('raised', 'general_manager')).toBe('بانتظار اطلاعك')
  expect(statusFor('returned', 'rep')).toBe('مُرجع إليك')
})
test('months step over the end of a year, and visits are counted in Arabic', () => {
  expect(addMonths('2027-01', -1)).toBe('2026-12')
  expect([1, 2, 7, 11, 103].map(visitCount)).toEqual(['زيارة واحدة', 'زيارتان', '7 زيارات', '11 زيارة', '103 زيارات'])
})
