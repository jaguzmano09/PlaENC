import { strict as assert } from 'node:assert'
import { describe, test } from 'node:test'
import { buildInlineKeyboard, parseTelegramReply, serializeTelegramReply } from './reply-payload.ts'

describe('Telegram reply payload', () => {
  test('builds inline buttons with option ids as callback data', () => {
    const keyboard = buildInlineKeyboard([
      { id: 'account:account-airtm', label: 'Airtm (USDC)' },
      { id: 'cancel', label: 'Cancelar' },
    ])
    assert.deepEqual(keyboard, [
      [{ text: 'Airtm (USDC)', callback_data: 'account:account-airtm' }],
      [{ text: 'Cancelar', callback_data: 'cancel' }],
    ])
  })

  test('round-trips text and keyboard and still reads legacy plain text', () => {
    const payload = { text: 'Elige una cuenta', inline_keyboard: buildInlineKeyboard([{ id: 'cancel', label: 'Cancelar' }]) }
    assert.deepEqual(parseTelegramReply(serializeTelegramReply(payload)), payload)
    assert.deepEqual(parseTelegramReply('Listo, cancelé el borrador.'), { text: 'Listo, cancelé el borrador.' })
  })
})
