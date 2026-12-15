export function shippingCents(subtotal: number) {
  if (!Number.isSafeInteger(subtotal) || subtotal < 0) throw new RangeError()
  return subtotal > 5000 ? 0 : 500
}
