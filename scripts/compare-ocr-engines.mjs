import { mkdtemp, readFile, rm, rmdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { gunzipSync } from 'node:zlib'
import sharp from 'sharp'
import { fixtures as syntheticFixtures, receiptSvg } from './ocr-benchmark-fixtures.mjs'

globalThis.require = createRequire(import.meta.url)
const { preprocessReceipt } = await import('../lib/ocr/preprocess.ts')
const { extractTextFromImagesWithTesseract, discardTesseractWorker } = await import('../lib/ocr/tesseract.ts')
const { parseOcrText } = await import('../lib/ocr/parse.ts')
const { classifyReceiptDocument } = await import('../lib/ocr/document-kind.ts')

const python = process.argv[2]
const cordDirectory = process.argv[3]
const sampleSize = Number(process.argv[4] ?? 30)
if (!python || (cordDirectory && (!Number.isInteger(sampleSize) || sampleSize < 1 || sampleSize > 100))) throw new Error('Usage: node --experimental-strip-types scripts/compare-ocr-engines.mjs <paddle-python-executable> [CORD-test-directory] [sample-size]')
const fixtures = cordDirectory ? gunzipSync(await readFile(join(cordDirectory, 'cord-test.jsonl.gz'))).toString('utf8').trim().split('\n').map(JSON.parse)
  .filter((record) => typeof record.ground_truth?.gt_parse?.total?.total_price === 'string' && Number(record.ground_truth.gt_parse.total.total_price.replace(/[^\d]/g, '')) > 0)
  .slice(0, sampleSize).map((record) => ({ imageFile: record.image_file, expectedAmount: Number(record.ground_truth.gt_parse.total.total_price.replace(/[^\d]/g, '')) })) : syntheticFixtures
if (cordDirectory && fixtures.length !== sampleSize) throw new Error('CORD does not contain the requested number of annotated examples')
const directory = await mkdtemp(join(tmpdir(), 'plaenc-ocr-eval-'))
const outputPath = join(directory, 'paddle-results.json')
const tesseract = []
const score = (fixture, text, durationMs) => {
  const parsed = parseOcrText(text)
  return { amount: parsed.amount === fixture.expectedAmount ? 'exact' : parsed.amount ? 'wrong' : 'missing',
    date: !fixture.expectedDate ? 'not-evaluated' : parsed.occurred_at === fixture.expectedDate ? 'exact' : parsed.occurred_at ? 'wrong' : 'missing',
    kind: classifyReceiptDocument(text), durationMs }
}
try {
  for (const [index, fixture] of fixtures.entries()) {
    let original
    if (cordDirectory) {
      if (fixture.imageFile !== fixture.imageFile.split(/[\\/]/).at(-1)) throw new Error('Invalid CORD image filename')
      original = await readFile(join(cordDirectory, 'images', fixture.imageFile))
    } else {
      let image = sharp(receiptSvg(fixture)).png()
      if (fixture.transform === 'blur') image = image.blur(1.2)
      if (fixture.transform === 'rotate') image = image.rotate(3, { background: '#fff' })
      if (fixture.transform === 'dim') image = image.modulate({ brightness: 0.65 }).blur(0.6)
      if (fixture.transform === 'small') image = image.resize({ width: 520 })
      original = await image.toBuffer()
    }
    await writeFile(join(directory, `${String(index).padStart(2, '0')}.png`), await sharp(original).png().toBuffer())
    const started = performance.now()
    try {
      const variants = await preprocessReceipt(original)
      const result = await extractTextFromImagesWithTesseract([original, ...variants.map((variant) => variant.buffer)])
      tesseract.push(score(fixture, result.text, Math.round(performance.now() - started)))
    } catch {
      tesseract.push({ amount: 'error', date: 'error', kind: 'error', durationMs: Math.round(performance.now() - started) })
    }
  }
  await discardTesseractWorker()
  const exitCode = await new Promise((resolve, reject) => {
    const child = spawn(python, ['scripts/ocr-benchmark-paddle.py', directory, outputPath], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK: 'True' } })
    const timeout = setTimeout(() => child.kill(), 300_000)
    child.once('error', (error) => { clearTimeout(timeout); reject(error) })
    child.once('close', (code) => { clearTimeout(timeout); resolve(code) })
  })
  if (exitCode !== 0) throw new Error(`Paddle benchmark failed with exit code ${exitCode}`)
  const paddle = JSON.parse(await readFile(outputPath, 'utf8'))
  const summary = (rows) => {
    const durations = rows.map((row) => row.durationMs).sort((a, b) => a - b)
    return { total: rows.length, amountExact: rows.filter((row) => row.amount === 'exact').length,
      amountWrong: rows.filter((row) => row.amount === 'wrong').length, amountMissing: rows.filter((row) => row.amount === 'missing').length,
      dateEvaluated: rows.filter((row) => row.date !== 'not-evaluated' && row.date !== 'error').length,
      dateExact: rows.filter((row) => row.date === 'exact').length, errors: rows.filter((row) => row.amount === 'error').length,
      transferEvaluated: fixtures.filter((fixture) => fixture.expectedKind === 'transfer').length,
      transferCorrect: rows.filter((row, i) => fixtures[i].expectedKind === 'transfer' && row.kind === 'transfer').length,
      p50Ms: durations[Math.ceil(durations.length * .5) - 1], p95Ms: durations[Math.ceil(durations.length * .95) - 1] }
  }
  const paddleRows = fixtures.map((fixture, index) => {
    const result = paddle.records.find((row) => row.id === String(index).padStart(2, '0'))
    return !result || result.error ? { amount: 'error', date: 'error', kind: 'error', durationMs: result?.durationMs ?? 0 }
      : score(fixture, result.text, result.durationMs)
  })
  console.log(JSON.stringify({ dataset: cordDirectory ? 'CORD test split; first annotated rows in annotation order; not Colombian receipts' : 'synthetic Colombian-style fixtures; not real receipts', tesseract: summary(tesseract), paddle: { ...summary(paddleRows), detector: paddle.detector, startupMs: paddle.startupMs }, cases: fixtures.map((fixture, index) => ({ id: index, layout: fixture.layout ?? 'source', transform: fixture.transform ?? 'clean', tesseract: tesseract[index], paddle: paddleRows[index] })) }, null, 2))
} finally {
  await discardTesseractWorker()
  await Promise.all(fixtures.map((_, index) => rm(join(directory, `${String(index).padStart(2, '0')}.png`), { force: true })))
  await rm(outputPath, { force: true })
  await rmdir(directory)
}
