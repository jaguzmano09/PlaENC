import { createHmac, timingSafeEqual } from 'node:crypto'

export function hasValidPortfolioCronSignature(
  timestamp: string | null,
  signature: string | null,
  secret: string | undefined,
  nowSeconds = Math.floor(Date.now() / 1_000),
) {
  if (!secret || !timestamp || !signature || !/^\d{10}$/.test(timestamp) || !/^[a-f0-9]{64}$/i.test(signature)) return false
  if (Math.abs(nowSeconds - Number(timestamp)) > 300) return false
  const expected = createHmac('sha256', secret).update(timestamp).digest()
  const supplied = Buffer.from(signature, 'hex')
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}
