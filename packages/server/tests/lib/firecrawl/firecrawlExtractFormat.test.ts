import { test } from 'node:test'
import assert from 'node:assert/strict'
import { firecrawlExtractFormat as extractFormat } from '@/lib/firecrawl/firecrawlExtractFormat'

const schema = { type: 'object', properties: { title: { type: 'string' } } }

test('firecrawlExtractFormat asks for the main data without a prompt or schema', () => {
  assert.deepEqual(extractFormat({ extract: undefined }), {
    type: 'json',
    prompt: 'Extract the main structured data from the page.',
  })
})

test('firecrawlExtractFormat keeps the prompt', () => {
  assert.deepEqual(extractFormat({ extract: { prompt: 'title' } }), {
    type: 'json',
    prompt: 'title',
  })
})

test('firecrawlExtractFormat keeps the schema', () => {
  assert.deepEqual(extractFormat({ extract: { schema } }), {
    type: 'json',
    schema,
  })
})

test('firecrawlExtractFormat keeps the prompt and the schema', () => {
  assert.deepEqual(extractFormat({ extract: { prompt: 'title', schema } }), {
    type: 'json',
    prompt: 'title',
    schema,
  })
})
