export type ExpenseMessageResult =
  | { ok: true; amount: number; description: string }
  | { ok: false; reason: 'missing_amount' | 'missing_description' | 'unsupported_format' }

const expenseVerb = /^(?:gaste|pague|compre|consumi)\s+/i

/** Parse a small, deterministic subset of Spanish COP expense messages. */
export function parseExpenseMessage(message: string): ExpenseMessageResult {
  const text = message.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  if (!text) return { ok: false, reason: 'missing_amount' }

  const body = text.replace(expenseVerb, '')
  const amountMatch = body.match(/^\$?\s*([\d.]+)(?:\s+(.*))?$/)
  if (!amountMatch) {
    return /\d/.test(body)
      ? { ok: false, reason: 'unsupported_format' }
      : { ok: false, reason: 'missing_amount' }
  }

  const rawAmount = amountMatch[1]
  if (!/^\d+$/.test(rawAmount) && !/^\d{1,3}(?:\.\d{3})+$/.test(rawAmount)) {
    return { ok: false, reason: 'unsupported_format' }
  }

  const amount = Number(rawAmount.replaceAll('.', ''))
  if (!Number.isSafeInteger(amount) || amount <= 0) return { ok: false, reason: 'unsupported_format' }

  const description = (amountMatch[2] ?? '').replace(/^en\s+/i, '').trim().replace(/^[,.;\s]+|[,.;\s]+$/g, '')
  if (!description) return { ok: false, reason: 'missing_description' }

  return { ok: true, amount, description }
}
