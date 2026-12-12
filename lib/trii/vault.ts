import 'server-only'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

const KEY_BYTES = 32

function encryptionKey() {
  const encoded = process.env.TRII_TOKEN_ENCRYPTION_KEY
  if (!encoded) throw new Error('trii_vault_unavailable')
  const key = Buffer.from(encoded, 'base64')
  if (key.length !== KEY_BYTES) throw new Error('trii_vault_unavailable')
  return key
}

export function encryptTriiTokens(tokens: unknown) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv)
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(tokens), 'utf8'), cipher.final()])
  return `v1.${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${ciphertext.toString('base64url')}`
}

export function decryptTriiTokens<T>(value: string): T {
  const [version, ivValue, tagValue, bodyValue, ...rest] = value.split('.')
  if (version !== 'v1' || !ivValue || !tagValue || !bodyValue || rest.length) throw new Error('trii_vault_unavailable')
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivValue, 'base64url'))
  decipher.setAuthTag(Buffer.from(tagValue, 'base64url'))
  const plaintext = Buffer.concat([decipher.update(Buffer.from(bodyValue, 'base64url')), decipher.final()]).toString('utf8')
  return JSON.parse(plaintext) as T
}
