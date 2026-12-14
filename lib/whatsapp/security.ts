import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'

export type WhatsAppLinkConfiguration = {
  linkSecret: string
  senderHashSecret: string
  appSecret: string
  verifyToken: string
  phoneNumberId: string
  businessNumber: string
}

export type WhatsAppExpenseConfiguration = WhatsAppLinkConfiguration & {
  accessToken: string
  graphApiVersion: string
}

function secret(value: string | undefined, minimumLength = 32): value is string {
  return typeof value === 'string' && value.length >= minimumLength
}

export function getWhatsAppLinkConfiguration(): WhatsAppLinkConfiguration | null {
  if (process.env.WHATSAPP_LINKING_ENABLED !== 'true') return null
  const linkSecret = process.env.WHATSAPP_LINK_SECRET
  const senderHashSecret = process.env.WHATSAPP_SENDER_HASH_SECRET
  const appSecret = process.env.WHATSAPP_APP_SECRET
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() ?? ''
  const businessNumber = process.env.WHATSAPP_BUSINESS_NUMBER?.replace(/\D/g, '') ?? ''

  if (!secret(linkSecret) || !secret(senderHashSecret) || !secret(appSecret)
    || !secret(verifyToken, 24) || !/^\d{1,40}$/.test(phoneNumberId ?? '')
    || !/^\d{8,15}$/.test(businessNumber ?? '')) return null

  return { linkSecret, senderHashSecret, appSecret, verifyToken, phoneNumberId, businessNumber }
}

export function getWhatsAppExpenseConfiguration(): WhatsAppExpenseConfiguration | null {
  if (process.env.WHATSAPP_EXPENSE_CAPTURE_ENABLED !== 'true') return null
  const linking = getWhatsAppLinkConfiguration()
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN
  const graphApiVersion = process.env.WHATSAPP_GRAPH_API_VERSION?.trim() ?? ''
  if (!linking || !secret(accessToken, 40) || !/^v\d{1,3}\.\d{1,2}$/.test(graphApiVersion)) return null
  return { ...linking, accessToken, graphApiVersion }
}

export function keyedDigest(secretValue: string, value: string) {
  return createHmac('sha256', secretValue).update(value, 'utf8').digest('hex')
}

export function constantTimeTextEqual(expected: string, actual: string) {
  const expectedBytes = Buffer.from(expected)
  const actualBytes = Buffer.from(actual)
  return expectedBytes.length === actualBytes.length && timingSafeEqual(expectedBytes, actualBytes)
}

export function isValidMetaSignature(rawBody: Buffer, header: string | null, appSecret: string) {
  if (!header || !/^sha256=[a-f0-9]{64}$/i.test(header)) return false
  const expected = `sha256=${createHmac('sha256', appSecret).update(rawBody).digest('hex')}`
  return constantTimeTextEqual(expected, header.toLowerCase())
}
