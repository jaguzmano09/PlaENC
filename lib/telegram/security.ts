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

const secret = (value: string | undefined, min = 32): value is string => typeof value === 'string' && value.length >= min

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
