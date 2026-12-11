import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import sharp from 'sharp'

// Node's TypeScript runner needs require for the existing Tesseract worker path.
globalThis.require = createRequire(import.meta.url)
const { preprocessReceipt } = await import('../lib/ocr/preprocess.ts')
const { extractTextFromImagesWithTesseract, discardTesseractWorker } = await import('../lib/ocr/tesseract.ts')
const { parseOcrText } = await import('../lib/ocr/parse.ts')
const { classifyReceiptDocument } = await import('../lib/ocr/document-kind.ts')

import { fixtures, receiptSvg } from './ocr-benchmark-fixtures.mjs'

let exactAmount = 0
let exactDate = 0
let transferDetected = 0
const durations = []
const failures = []
try {
  for (const fixture of fixtures) {
    let image = sharp(receiptSvg(fixture)).png()
    if (fixture.transform === 'blur') image = image.blur(1.2)
    if (fixture.transform === 'rotate') image = image.rotate(3, { background: '#fff' })
    if (fixture.transform === 'dim') image = image.modulate({ brightness: 0.65 }).blur(0.6)
    if (fixture.transform === 'small') image = image.resize({ width: 520 })
    const original = await image.toBuffer()
    const started = performance.now()
    const variants = await preprocessReceipt(original)
    const preprocessMs = Math.round(performance.now() - started)
    const result = await extractTextFromImagesWithTesseract([original, ...variants.map((variant) => variant.buffer)])
    const parsed = parseOcrText(result.text)
    const kind = result.documentKind ?? classifyReceiptDocument(result.text)
    const amountCorrect = parsed.amount === fixture.expectedAmount
    const dateCorrect = parsed.occurred_at === fixture.expectedDate
    if (!amountCorrect || !dateCorrect || (fixture.expectedKind === 'transfer' && kind !== 'transfer')) failures.push({ merchant: fixture.merchant, amount: parsed.amount, date: parsed.occurred_at, kind })
    if (parsed.amount === fixture.expectedAmount) exactAmount += 1
    if (parsed.occurred_at === fixture.expectedDate) exactDate += 1
    if (fixture.expectedKind === 'transfer' && kind === 'transfer') transferDetected += 1
    const durationMs = Math.round(performance.now() - started)
    durations.push(durationMs)
    console.log(JSON.stringify({ merchant: fixture.merchant, layout: fixture.layout ?? 'simple', transform: fixture.transform ?? 'clean', amountCorrect, dateCorrect, kind, preprocessMs, durationMs, variantsRead: result.variantsRead, ocrConfidence: Math.round(result.confidence) }))
  }
} finally {
  await discardTesseractWorker()
}

const sorted = durations.toSorted((a, b) => a - b)
console.log(JSON.stringify({ fixtures: fixtures.length, exactAmount, exactDate, transferDetected, p50Ms: sorted[Math.ceil(sorted.length * 0.5) - 1], p95Ms: sorted[Math.ceil(sorted.length * 0.95) - 1], failures }))
assert.equal(exactAmount, fixtures.length, 'Synthetic receipt amount accuracy regressed')
assert.equal(exactDate, fixtures.length, 'Synthetic receipt date accuracy regressed')
assert.equal(transferDetected, 1, 'Synthetic transfer voucher classification regressed')
