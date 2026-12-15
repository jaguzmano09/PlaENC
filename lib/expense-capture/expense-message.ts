export type ExpenseMessageResult =
  | { ok: true; amount: number; description: string }
  | { ok: false; reason: 'missing_amount'; description: string }
  | { ok: false; reason: 'missing_description'; amount: number }
  | { ok: false; reason: 'unsupported_format' }

const expenseVerb = /^(?:gast[eé]|pagu[eé]|compr[eé]|consum[ií])\s+/i

/** Parse a small, deterministic subset of Spanish COP expense messages. */
export function parseExpenseMessage(message: string): ExpenseMessageResult {
  const text = message.trim()
  if (!text) return { ok: false, reason: 'missing_amount', description: '' }

  const body = text.replace(expenseVerb, '')
  const amountMatch = body.match(/^\$?\s*([\d.,]+)(?:\s+(.*))?$/)
  if (!amountMatch) {
    return /\d/.test(body)
      ? { ok: false, reason: 'unsupported_format' }
      : { ok: false, reason: 'missing_amount', description: body.replace(/^en\s+/i, '').trim() }
  }

  const rawAmount = amountMatch[1]
  if (!/^\d+$/.test(rawAmount) && !/^\d{1,3}(?:\.\d{3})+$/.test(rawAmount)) {
    return { ok: false, reason: 'unsupported_format' }
  }

  const amount = Number(rawAmount.replaceAll('.', ''))
  if (!Number.isSafeInteger(amount) || amount <= 0) return { ok: false, reason: 'unsupported_format' }

  const description = (amountMatch[2] ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ')
    .replace(/^en\s+/i, '').trim().replace(/^[,.;\s]+|[,.;\s]+$/g, '')
  if (!description) return { ok: false, reason: 'missing_description', amount }

  return { ok: true, amount, description }
}
