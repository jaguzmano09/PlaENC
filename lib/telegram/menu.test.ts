import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { menuLabelForCallback, shouldAskToReplaceDraft, TELEGRAM_INLINE_MENU, TELEGRAM_MENU } from './menu.ts'

test('new complete expenses require an explicit replacement decision outside correction', () => {
  assert.equal(shouldAskToReplaceDraft('awaiting_account', true, true, 'Gasté 5000 en café'), true)
  assert.equal(shouldAskToReplaceDraft('awaiting_details_confirmation', true, false, '5000 en café'), true)
  assert.equal(shouldAskToReplaceDraft('awaiting_correction', true, true, 'Gasté 5000 en café'), false)
  assert.equal(shouldAskToReplaceDraft('awaiting_account', false, false, 'Dale'), false)
})

test('inline menu routes every visible action and rejects unknown callbacks', () => {
  for (const button of TELEGRAM_INLINE_MENU.flat()) assert.equal(menuLabelForCallback(button.callback_data), button.text)
  assert.equal(menuLabelForCallback('nav:menu'), TELEGRAM_MENU.home)
  assert.equal(menuLabelForCallback('nav:unknown'), '')
})

test('the menu exposes the four primary actions and help', () => {
  const labels = TELEGRAM_INLINE_MENU.flat().map((button) => button.text)
  for (const label of [TELEGRAM_MENU.expense, TELEGRAM_MENU.income, TELEGRAM_MENU.today, TELEGRAM_MENU.month, TELEGRAM_MENU.help]) assert.ok(labels.includes(label))
})
