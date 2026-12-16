import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'

export type TelegramConfiguration = {
  botToken: string
  botUsername: string
  webhookSecret: string
  linkSecret: string
  chatHashSecret: string
  linkingEnabled: boolean
  expenseCaptureEnabled: boolean
}

// Telegram only accepts a public HTTPS origin for the webhook and the login widget.
// Keep this list aligned with the deployment domains documented in the README.
export const TELEGRAM_ALLOWED_HOSTS = ['plaenc.vercel.app', 'control-de-gastos-personales-nine.vercel.app']

const secret = (value: string | undefined, min = 32): value is string => typeof value === 'string' && value.length >= min

export function telegramPublicUrl(path: string): URL | null {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL
  if (!siteUrl) return null
  try {
    const url = new URL(path, siteUrl)
    if (url.protocol !== 'https:' || !TELEGRAM_ALLOWED_HOSTS.includes(url.hostname)) return null
    return url
  } catch { return null }
}

export function getTelegramConfiguration(): TelegramConfiguration | null {
  const botToken = process.env.TELEGRAM_BOT_TOKEN
  const botUsername = process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, '').trim() ?? ''
  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET
  const linkSecret = process.env.TELEGRAM_LINK_SECRET
  const chatHashSecret = process.env.TELEGRAM_CHAT_HASH_SECRET
  if (!secret(botToken, 40) || !/^[A-Za-z0-9_]{5,32}$/.test(botUsername)
    || !secret(webhookSecret, 32) || webhookSecret.length > 256 || !/^[A-Za-z0-9_-]+$/.test(webhookSecret)
    || !secret(linkSecret) || !secret(chatHashSecret)) return null
  const linkingEnabled = process.env.TELEGRAM_LINKING_ENABLED === 'true'
  return {
    botToken,
    botUsername,
    webhookSecret,
    linkSecret,
    chatHashSecret,
    linkingEnabled,
    expenseCaptureEnabled: linkingEnabled && process.env.TELEGRAM_EXPENSE_CAPTURE_ENABLED === 'true',
  }
}

export function keyedDigest(secretValue: string, value: string) {
  return createHmac('sha256', secretValue).update(value, 'utf8').digest('hex')
}

export function constantTimeTextEqual(expected: string, actual: string) {
  const left = Buffer.from(expected)
  const right = Buffer.from(actual)
  return left.length === right.length && timingSafeEqual(left, right)
}
