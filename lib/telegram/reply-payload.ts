export type TelegramInlineButton = { text: string; callback_data: string }
export type TelegramReplyPayload = { text: string; inline_keyboard?: TelegramInlineButton[][] }

const MAX_BUTTONS = 30
const MAX_BUTTON_LABEL = 64
const MAX_CALLBACK_DATA = 64

function buttonLabel(label: string) {
  const clean = label.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  return clean.length > MAX_BUTTON_LABEL ? `${clean.slice(0, MAX_BUTTON_LABEL - 1)}…` : clean
}

export function buildInlineKeyboard(options: { id: string; label: string }[]): TelegramInlineButton[][] {
  return options.slice(0, MAX_BUTTONS)
    .filter((option) => option.id.length > 0 && Buffer.byteLength(option.id, 'utf8') <= MAX_CALLBACK_DATA && option.label.trim().length > 0)
    .map((option) => [{ text: buttonLabel(option.label), callback_data: option.id }])
}

export function serializeTelegramReply(payload: TelegramReplyPayload) {
  return JSON.stringify(payload)
}

export function parseTelegramReply(value: string): TelegramReplyPayload {
  try {
    const parsed = JSON.parse(value) as unknown
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>
      if (typeof record.text === 'string') {
        const keyboard = Array.isArray(record.inline_keyboard)
          ? record.inline_keyboard
            .filter((row): row is unknown[] => Array.isArray(row))
            .map((row) => row.filter((button): button is TelegramInlineButton => {
              if (typeof button !== 'object' || button === null || Array.isArray(button)) return false
              const item = button as Record<string, unknown>
              return typeof item.text === 'string' && typeof item.callback_data === 'string'
                && item.callback_data.length > 0 && Buffer.byteLength(item.callback_data, 'utf8') <= MAX_CALLBACK_DATA
            }))
            .filter((row) => row.length > 0)
            .slice(0, MAX_BUTTONS)
          : undefined
        return keyboard && keyboard.length > 0
          ? { text: record.text, inline_keyboard: keyboard }
          : { text: record.text }
      }
    }
  } catch { /* Older envelopes contain plain text. */ }
  return { text: value }
}
