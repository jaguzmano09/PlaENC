import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { parseIncomeMessage } from './income-message.ts'

test('reads income amounts and descriptions with Colombian separators', () => {
  assert.deepEqual(parseIncomeMessage('Recibí 1.250.000 por salario'), { ok: true, amount: 1250000, description: 'salario' })
  assert.deepEqual(parseIncomeMessage('Me pagaron 12,50 por trabajo'), { ok: true, amount: 12.5, description: 'trabajo' })
})

test('asks for missing data and refuses ambiguous or invalid amounts', () => {
  assert.deepEqual(parseIncomeMessage('Recibí 15'), { ok: false, reason: 'missing_description', amount: 15 })
  assert.deepEqual(parseIncomeMessage('salario'), { ok: false, reason: 'missing_amount', description: 'salario' })
  for (const input of ['12.50 por trabajo', '1,234 por trabajo', '0 por trabajo']) assert.deepEqual(parseIncomeMessage(input), { ok: false, reason: 'unsupported_format' })
})
