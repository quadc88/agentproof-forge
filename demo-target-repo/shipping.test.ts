import { expect, test } from 'vitest'
import { shippingCents } from './shipping'
test('REQ-1 charge 500 cents below the threshold', () => {
  expect(shippingCents(0)).toBe(500)
  expect(shippingCents(4999)).toBe(500)
})
test('REQ-2 free shipping from 5000 cents inclusive', () => {
  expect(shippingCents(5000)).toBe(0)
  expect(shippingCents(5001)).toBe(0)
})
test('REQ-3 reject negative or fractional cents', () => {
  expect(() => shippingCents(-1)).toThrow(RangeError)
  expect(() => shippingCents(1.5)).toThrow(RangeError)
})
