import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { shouldAskToReplaceDraft, TELEGRAM_MENU, TELEGRAM_MENU_KEYBOARD } from './menu.ts'

test('new complete expenses require an explicit replacement decision outside correction', () => {
  assert.equal(shouldAskToReplaceDraft('awaiting_account', true, true, 'Gasté 5000 en café'), true)
  assert.equal(shouldAskToReplaceDraft('awaiting_details_confirmation', true, false, '5000 en café'), true)
  assert.equal(shouldAskToReplaceDraft('awaiting_correction', true, true, 'Gasté 5000 en café'), false)
  assert.equal(shouldAskToReplaceDraft('awaiting_account', false, false, 'Dale'), false)
})

test('the menu exposes the four primary actions and help', () => {
  const labels = TELEGRAM_MENU_KEYBOARD.flat().map((button) => button.text)
  for (const label of [TELEGRAM_MENU.expense, TELEGRAM_MENU.income, TELEGRAM_MENU.today, TELEGRAM_MENU.month, TELEGRAM_MENU.help]) assert.ok(labels.includes(label))
})
