import 'server-only'
import { createHash, createHmac, randomBytes } from 'node:crypto'
import { decryptTelegramReply, encryptTelegramReply } from './reply-cache.ts'

type DraftEnvelope = { version: 3; ciphertext: string; commitment: string }

function key(secret: string, ownerId: string) {
  return createHmac('sha256', secret).update('plaenc:telegram:draft:v3\0').update(ownerId).digest('hex')
}

// The random nonce is encrypted along with the draft, preventing an offline
// dictionary attack on the public commitment for small amounts or descriptions.
export function sealTelegramDraft(secret: string, ownerId: string, draft: unknown): DraftEnvelope {
  const plaintext = JSON.stringify({ nonce: randomBytes(32).toString('hex'), owner: ownerId, draft })
  return { version: 3, ciphertext: encryptTelegramReply(key(secret, ownerId), plaintext), commitment: createHash('sha256').update(plaintext, 'utf8').digest('hex') }
}

export function openTelegramDraft(secret: string, ownerId: string, value: unknown) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Invalid draft envelope')
  const envelope = value as Partial<DraftEnvelope>
  if (envelope.version !== 3 || typeof envelope.ciphertext !== 'string' || typeof envelope.commitment !== 'string' || !/^[a-f0-9]{64}$/.test(envelope.commitment)) throw new Error('Invalid draft envelope')
  const plaintext = decryptTelegramReply(key(secret, ownerId), envelope.ciphertext)
  if (createHash('sha256').update(plaintext, 'utf8').digest('hex') !== envelope.commitment) throw new Error('Invalid draft commitment')
  const parsed: unknown = JSON.parse(plaintext)
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('Invalid draft payload')
  const payload = parsed as Record<string, unknown>
  if (payload.owner !== ownerId || typeof payload.nonce !== 'string' || !/^[a-f0-9]{64}$/.test(payload.nonce) || !('draft' in payload)) throw new Error('Invalid draft payload')
  return { draft: payload.draft, plaintext }
}
