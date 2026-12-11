import assert from 'node:assert/strict'
import test from 'node:test'
import { extractResponseText, scoreTranscription, validateEndpoint } from './benchmark-qwen-ocr.mjs'

test('remote inference is opt-in and encrypted', () => {
  assert.throws(() => validateEndpoint('https://example.com/v1/chat/completions'), /--allow-remote/)
  assert.throws(() => validateEndpoint('http://example.com/v1/chat/completions', true), /HTTPS/)
  assert.throws(() => validateEndpoint('https://user:secret@example.com/v1/chat/completions', true), /Invalid endpoint/)
  assert.equal(validateEndpoint('http://127.0.0.1:11434/v1/chat/completions').hostname, '127.0.0.1')
})

test('transcription response is parsed without accepting missing content', () => {
  assert.equal(extractResponseText({ choices: [{ message: { content: 'TOTAL 12.700' } }] }), 'TOTAL 12.700')
  assert.throws(() => extractResponseText({ choices: [] }), /no transcription/)
})

test('model output uses the same PlaENC parser and transfer classifier', () => {
  const result = scoreTranscription({ expectedAmount: 12700, expectedKind: 'transfer' }, 'Comprobante de transferencia\nValor transferido: $12.700')
  assert.equal(result.amount, 'exact')
  assert.equal(result.transfer, true)
})
