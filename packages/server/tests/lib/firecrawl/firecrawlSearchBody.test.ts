import { test } from 'node:test'
import assert from 'node:assert/strict'
import { firecrawlSearchBody as searchBody } from '@/lib/firecrawl/firecrawlSearchBody'

test('firecrawlSearchBody drops pageOptions when v0 skipped fetching page content', () => {
  assert.deepEqual(
    searchBody({ body: { pageOptions: { fetchPageContent: false } } }),
    {},
  )
})

test('firecrawlSearchBody scrapes markdown when v0 fetched page content', () => {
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

test('firecrawlSearchBody keeps the v0 onlyMainContent choice', () => {
  assert.deepEqual(
    searchBody({ body: { pageOptions: { onlyMainContent: true } } }),
    { scrapeOptions: { formats: ['markdown'], onlyMainContent: true } },
  )
})

test('firecrawlSearchBody passes a v2 body through', () => {
  const body = { limit: 5, scrapeOptions: { formats: ['markdown'] } }

  assert.deepEqual(searchBody({ body }), body)
  assert.deepEqual(searchBody({ body: {} }), {})
  assert.deepEqual(searchBody({ body: null }), {})
})
