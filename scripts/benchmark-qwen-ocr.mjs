import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { join } from 'node:path'
import { availableParallelism } from 'node:os'
import sharp from 'sharp'
import { fixtures as syntheticFixtures, receiptSvg } from './ocr-benchmark-fixtures.mjs'
import { parseOcrText } from '../lib/ocr/parse.ts'
import { classifyReceiptDocument } from '../lib/ocr/document-kind.ts'

const TRANSCRIPTION_PROMPT = 'Transcribe all visible text in this receipt or transfer proof exactly as printed. Preserve line breaks, dates, amounts, currency symbols and headings. Do not infer missing information, calculate totals or add explanations.'

export function validateEndpoint(value, allowRemote = false) {
  const url = new URL(value)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (!local && !allowRemote) throw new Error('Remote inference requires --allow-remote and synthetic fixtures only')
  if (!local && url.protocol !== 'https:') throw new Error('Remote inference requires HTTPS')
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error('Invalid endpoint')
  if (!url.pathname.endsWith('/chat/completions')) throw new Error('Endpoint must end in /chat/completions')
  return url
}

export function extractResponseText(response) {
  const content = response?.choices?.[0]?.message?.content ?? response?.message?.content
  if (typeof content === 'string') return content
  if (Array.isArray(content)) return content.filter((item) => item?.type === 'text' && typeof item.text === 'string').map((item) => item.text).join('\n')
  throw new Error('Model returned no transcription')
}

export function scoreTranscription(fixture, text) {
  const parsed = parseOcrText(text)
  return {
    amount: parsed.amount === fixture.expectedAmount ? 'exact' : parsed.amount ? 'wrong' : 'missing',
    date: !fixture.expectedDate ? 'not-evaluated' : parsed.occurred_at === fixture.expectedDate ? 'exact' : parsed.occurred_at ? 'wrong' : 'missing',
    transfer: fixture.expectedKind === 'transfer' ? classifyReceiptDocument(text) === 'transfer' : 'not-evaluated',
  }
}

async function main() {
  const args = process.argv.slice(2)
  const allowRemote = args.includes('--allow-remote')
  const positional = args.filter((arg) => arg !== '--allow-remote')
  const [endpointValue, model, datasetDirectory, sampleCountValue] = positional
  if (!endpointValue || !model || positional.length > 4 || args.filter((arg) => arg === '--allow-remote').length > 1) throw new Error('Usage: node --experimental-strip-types scripts/benchmark-qwen-ocr.mjs <chat-completions-url> <model> [CORD-directory] [sample-count] [--allow-remote]')
  const endpoint = validateEndpoint(endpointValue, allowRemote)
  const count = Number(sampleCountValue ?? 30)
  if (!Number.isInteger(count) || count < 1 || count > 100) throw new Error('Invalid sample count')
  if (datasetDirectory && allowRemote) throw new Error('Remote evaluation is limited to synthetic fixtures')
  const fixtures = datasetDirectory
    ? gunzipSync(await readFile(join(datasetDirectory, 'cord-test.jsonl.gz'))).toString('utf8').trim().split('\n').map(JSON.parse)
      .filter((record) => typeof record.ground_truth?.gt_parse?.total?.total_price === 'string' && Number(record.ground_truth.gt_parse.total.total_price.replace(/[^\d]/g, '')) > 0)
      .slice(0, count).map((record) => ({ imageFile: record.image_file, expectedAmount: Number(record.ground_truth.gt_parse.total.total_price.replace(/[^\d]/g, '')) }))
    : syntheticFixtures
  if (datasetDirectory && fixtures.length !== count) throw new Error('Dataset lacks requested annotated cases')
  const cases = []
  const ollama = endpoint.hostname === '127.0.0.1' && endpoint.port === '11434'
  const contextTokens = ollama ? Math.max(512, Math.min(2048, Math.floor(Number((await import('node:os')).freemem()) / 1024 ** 3) * 512)) : undefined
  const maxTokens = 256
  for (const [index, fixture] of fixtures.entries()) {
    let image
    if (datasetDirectory) {
      if (fixture.imageFile !== fixture.imageFile.split(/[\\/]/).at(-1)) throw new Error('Invalid dataset image path')
      image = await readFile(join(datasetDirectory, 'images', fixture.imageFile))
    } else {
      let source = sharp(receiptSvg(fixture)).png()
      if (fixture.transform === 'blur') source = source.blur(1.2)
      if (fixture.transform === 'rotate') source = source.rotate(3, { background: '#fff' })
      if (fixture.transform === 'dim') source = source.modulate({ brightness: 0.65 }).blur(0.6)
      if (fixture.transform === 'small') source = source.resize({ width: 520 })
      image = await source.toBuffer()
    }
    const png = await sharp(image).resize({ width: 1024, height: 1536, fit: 'inside', withoutEnlargement: true }).png().toBuffer()
    image = null
    const started = performance.now()
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(process.env.OCR_BENCHMARK_API_KEY ? { Authorization: `Bearer ${process.env.OCR_BENCHMARK_API_KEY}` } : {}) },
        body: JSON.stringify(ollama
          ? { model, stream: false, keep_alive: 0, options: { num_ctx: contextTokens, num_predict: maxTokens, num_thread: Math.max(1, Math.min(4, availableParallelism() - 1)) }, messages: [{ role: 'user', content: TRANSCRIPTION_PROMPT, images: [png.toString('base64')] }] }
          : { model, stream: false, temperature: 0, max_tokens: maxTokens, messages: [{ role: 'user', content: [{ type: 'text', text: TRANSCRIPTION_PROMPT }, { type: 'image_url', image_url: { url: `data:image/png;base64,${png.toString('base64')}` } }] }] }),
        signal: AbortSignal.timeout(120_000),
        redirect: 'error',
        cache: 'no-store',
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const result = scoreTranscription(fixture, extractResponseText(await response.json()))
      cases.push({ id: index, ...result, durationMs: Math.round(performance.now() - started) })
      console.log(JSON.stringify({ case: index, ...cases.at(-1) }))
    } catch (error) {
      cases.push({ id: index, amount: 'error', date: 'error', transfer: 'error', durationMs: Math.round(performance.now() - started), error: error?.name === 'TimeoutError' ? 'timeout' : 'request-failed' })
      console.log(JSON.stringify({ case: index, ...cases.at(-1) }))
    }
    image = null
  }
  const durations = cases.map((item) => item.durationMs).sort((a, b) => a - b)
  console.log(JSON.stringify({ dataset: datasetDirectory ? 'CORD test split; not Colombian' : 'synthetic Colombian-style fixtures', model, contextTokens, maxTokens, total: cases.length, amountExact: cases.filter((item) => item.amount === 'exact').length, amountWrong: cases.filter((item) => item.amount === 'wrong').length, amountMissing: cases.filter((item) => item.amount === 'missing').length, dateExact: cases.filter((item) => item.date === 'exact').length, transferCorrect: cases.filter((item) => item.transfer === true).length, errors: cases.filter((item) => item.amount === 'error').length, p50Ms: durations[Math.ceil(durations.length * .5) - 1], p95Ms: durations[Math.ceil(durations.length * .95) - 1], cases }, null, 2))
}

if (process.argv[1]?.endsWith('benchmark-qwen-ocr.mjs')) await main()
