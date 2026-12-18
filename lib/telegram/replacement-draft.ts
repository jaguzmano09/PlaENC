import 'server-only'
import { createHmac } from 'node:crypto'
import { decryptTelegramReply, encryptTelegramReply } from './reply-cache.ts'

type Replacement = { text: string; previous_options: string[] }

function ownerKey(secret: string, ownerId: string) {
  return createHmac('sha256', secret).update('plaenc:telegram:replacement-owner:v1\0').update(ownerId).digest('hex')
}

export function protectReplacementDraft(secret: string, ownerId: string, replacement: Replacement) {
  return { owner_envelope: encryptTelegramReply(ownerKey(secret, ownerId), replacement.text), previous_options: replacement.previous_options }
}

export function readReplacementDraft(secret: string, ownerId: string, value: unknown): Replacement | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const item = value as Record<string, unknown>
  if (!Array.isArray(item.previous_options) || !item.previous_options.every((option) => typeof option === 'string')) return null
  if ('owner_envelope' in item) {
    if (typeof item.owner_envelope !== 'string') return null
    try { return { text: decryptTelegramReply(ownerKey(secret, ownerId), item.owner_envelope), previous_options: item.previous_options } }
    catch { return null }
  }
  if (typeof item.text_envelope === 'string') {
    try { return { text: decryptTelegramReply(secret, item.text_envelope), previous_options: item.previous_options } }
    catch { return null }
  }
  // Temporary compatibility for drafts created before encrypted replacements.
  return typeof item.text === 'string' ? { text: item.text, previous_options: item.previous_options } : null
}
