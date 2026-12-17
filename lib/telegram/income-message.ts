export type IncomeMessageResult =
  | { ok: true; amount: number; description: string }
  | { ok: false; reason: 'missing_amount'; description: string }
  | { ok: false; reason: 'missing_description'; amount: number }
  | { ok: false; reason: 'unsupported_format' }

const incomePrefix = /^(?:(?:recib[ií]|ingres[eé]|gan[eé])|me\s+pagaron)\s+/i

/** Interpret Colombian thousands and decimal separators without guessing. */
export function parseIncomeMessage(message: string): IncomeMessageResult {
  const text = message.trim().replace(incomePrefix, '')
  const match = text.match(/^\$?\s*([\d.,]+)(?:\s+(.*))?$/)
  if (!match) return /\d/.test(text) ? { ok: false, reason: 'unsupported_format' } : { ok: false, reason: 'missing_amount', description: text.replace(/^(?:por|de)\s+/i, '').trim() }
  const raw = match[1]
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(raw)) return { ok: false, reason: 'unsupported_format' }
  const amount = Number(raw.replaceAll('.', '').replace(',', '.'))
  if (!Number.isFinite(amount) || amount <= 0 || amount > 999_999_999_999 || !Number.isSafeInteger(Math.round(amount * 100))) return { ok: false, reason: 'unsupported_format' }
  const description = (match[2] ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').replace(/^(?:por|de)\s+/i, '').trim().replace(/^[,.;\s]+|[,.;\s]+$/g, '')
  if (!description) return { ok: false, reason: 'missing_description', amount }
  if (description.length > 2000) return { ok: false, reason: 'unsupported_format' }
  return { ok: true, amount, description }
}
