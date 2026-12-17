import { test } from 'node:test'
import assert from 'node:assert/strict'
import { searchBody } from '@/lib/functions/handleFunction/firecrawl/searchBody'

test('searchBody drops pageOptions when v0 skipped fetching page content', () => {
  assert.deepEqual(
    searchBody({ body: { pageOptions: { fetchPageContent: false } } }),
    {},
  )
})

test('searchBody scrapes markdown when v0 fetched page content', () => {
  assert.deepEqual(
    searchBody({
      body: {
        pageOptions: { fetchPageContent: true },
        searchOptions: { limit: 2 },
      },
    }),
    {
      limit: 2,
      scrapeOptions: { formats: ['markdown'], onlyMainContent: false },
    },
  )
})

test('searchBody scrapes markdown when v0 set only searchOptions', () => {
  assert.deepEqual(searchBody({ body: { searchOptions: { limit: 3 } } }), {
    limit: 3,
    scrapeOptions: { formats: ['markdown'], onlyMainContent: false },
  })
})

test('searchBody keeps the v0 onlyMainContent choice', () => {
  assert.deepEqual(
    searchBody({ body: { pageOptions: { onlyMainContent: true } } }),
    { scrapeOptions: { formats: ['markdown'], onlyMainContent: true } },
  )
})

test('searchBody passes a v2 body through', () => {
  const body = { limit: 5, scrapeOptions: { formats: ['markdown'] } }

  assert.deepEqual(searchBody({ body }), body)
  assert.deepEqual(searchBody({ body: {} }), {})
  assert.deepEqual(searchBody({ body: null }), {})
})
