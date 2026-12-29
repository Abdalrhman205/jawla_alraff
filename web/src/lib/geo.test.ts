import { expect, test } from 'vitest'
import { parsePoint, directionsUrl, distance, distanceText, nearestFirst, routeUrls } from './geo'

const at = (latitude: number, longitude: number) => ({ latitude, longitude })

test('distance and its text', () => {
  expect(distance(at(32, 13), at(33, 13))).toBeCloseTo(111_195, -2)
  expect(distanceText(334)).toBe('330 متر')
  expect(distanceText(1240)).toBe('1.2 كم')
})
test('the route goes to the nearest store left', () => {
  const [a, b, c] = [at(32.9, 13.3), at(32.9, 13.1), at(32.9, 13.2)]
  expect(nearestFirst([a, b, c], at(32.9, 13.05))).toEqual([b, c, a])
  expect(nearestFirst([])).toEqual([])
})
test('a day of seven stores becomes two Google Maps links of at most three stops each', () => {
  const urls = routeUrls(Array.from({ length: 7 }, (_, i) => at(32 + i, 13))).map((u) => new URL(u).searchParams)
  expect(urls.map((u) => u.get('waypoints')?.split('|').length)).toEqual([3, 2])
  expect(urls.map((u) => u.get('destination'))).toEqual(['35,13', '38,13'])
})
test('a store without a saved place is searched by name', () => {
  const store = { id: 1, name: 'مماش', market: 'طرابلس', contact_name: null, phone: null, latitude: null, longitude: null }
  expect(new URL(directionsUrl(store)).searchParams.get('query')).toBe('مماش طرابلس')
  expect(directionsUrl({ ...store, latitude: 32.8, longitude: 13.1 })).toContain('destination=32.8%2C13.1')
})

test('a place is read from coordinates or a long Google Maps link', () => {
  const p = { latitude: 32.8872, longitude: 13.1913 }
  expect(parsePoint('32.8872, 13.1913')).toEqual(p)
  expect(parsePoint('٣٢٫٨٨٧٢، ١٣٫١٩١٣')).toEqual(p)
  expect(parsePoint('https://www.google.com/maps/place/x/@32.1,13.1,17z/data=!3d32.8872!4d13.1913')).toEqual(p)
  expect(parsePoint('https://www.google.com/maps?q=32.8872,13.1913')).toEqual(p)
  expect(parsePoint('قرب البحر')).toBeNull()
  expect(parsePoint('132.8872, 13.1913')).toBeNull()
})
