import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractFormat } from '@/lib/functions/handleFunction/firecrawl/extractFormat'

const schema = { type: 'object', properties: { title: { type: 'string' } } }

test('extractFormat asks for the main data without a prompt or schema', () => {
  assert.deepEqual(extractFormat({ extract: undefined }), {
    type: 'json',
    prompt: 'Extract the main structured data from the page.',
  })
})

test('extractFormat keeps the prompt', () => {
  assert.deepEqual(extractFormat({ extract: { prompt: 'title' } }), {
    type: 'json',
    prompt: 'title',
  })
})

test('extractFormat keeps the schema', () => {
  assert.deepEqual(extractFormat({ extract: { schema } }), {
    type: 'json',
    schema,
  })
})

test('extractFormat keeps the prompt and the schema', () => {
  assert.deepEqual(extractFormat({ extract: { prompt: 'title', schema } }), {
    type: 'json',
    prompt: 'title',
    schema,
  })
})
