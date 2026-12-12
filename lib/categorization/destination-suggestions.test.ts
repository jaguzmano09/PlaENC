import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { buildDestinationPatterns, suggestDestination } from './destination-suggestions.ts'

const row = (description: string, account_id = 'account', wallet_id: string | null = 'wallet') => ({ description, type: 'Gasto', account_id, wallet_id })

test('learns repeated phrases and suggests only the same transaction type', () => {
  const patterns = buildDestinationPatterns([row('Pollo para el almuerzo'), row('Pollo para el almuerzo')])
  assert.equal(suggestDestination('Pollo del almuerzo', 'Gasto', patterns)?.walletId, 'wallet')
  assert.equal(suggestDestination('Pollo del almuerzo', 'Ingreso', patterns), null)
  assert.equal(suggestDestination('Pollo para la cena', 'Gasto', patterns), null)
})

test('does not suggest ambiguous destinations or isolated examples', () => {
  const patterns = buildDestinationPatterns([row('Spotify'), row('Spotify'), row('Spotify', 'other', null), row('Arroz')])
  assert.equal(suggestDestination('Spotify', 'Gasto', patterns), null)
  assert.equal(suggestDestination('Arroz', 'Gasto', patterns), null)
})
