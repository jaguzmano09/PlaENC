import 'server-only'
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto'

const KEY_CONTEXT = 'plaenc:telegram:webhook-reply:v1'

function deriveKey(secret: string) {
  return createHmac('sha256', secret).update(KEY_CONTEXT).digest()
}

export function encryptTelegramReply(secret: string, text: string) {
  if (Buffer.byteLength(text, 'utf8') > 8400) throw new Error('Telegram reply exceeds the cache limit')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', deriveKey(secret), iv)
  const ciphertext = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()])
  return `v1.${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${ciphertext.toString('base64url')}`
}

export function decryptTelegramReply(secret: string, envelope: string) {
  const [version, ivText, tagText, ciphertextText, extra] = envelope.split('.')
  if (version !== 'v1' || !ivText || !tagText || ciphertextText === undefined || extra !== undefined) throw new Error('Invalid Telegram reply envelope')
  const iv = Buffer.from(ivText, 'base64url')
  const tag = Buffer.from(tagText, 'base64url')
  const ciphertext = Buffer.from(ciphertextText, 'base64url')
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length > 8400) throw new Error('Invalid Telegram reply envelope')
  const decipher = createDecipheriv('aes-256-gcm', deriveKey(secret), iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
}
