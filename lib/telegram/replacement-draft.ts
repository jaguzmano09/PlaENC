import 'server-only'
import { decryptTelegramReply, encryptTelegramReply } from './reply-cache.ts'

type Replacement = { text: string; previous_options: string[] }

export function protectReplacementDraft(secret: string, replacement: Replacement) {
  return { text_envelope: encryptTelegramReply(secret, replacement.text), previous_options: replacement.previous_options }
}

export function readReplacementDraft(secret: string, value: unknown): Replacement | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const item = value as Record<string, unknown>
  if (!Array.isArray(item.previous_options) || !item.previous_options.every((option) => typeof option === 'string')) return null
  if (typeof item.text_envelope === 'string') {
    try { return { text: decryptTelegramReply(secret, item.text_envelope), previous_options: item.previous_options } }
    catch { return null }
  }
  // Temporary compatibility for drafts created before encrypted replacements.
  return typeof item.text === 'string' ? { text: item.text, previous_options: item.previous_options } : null
}
