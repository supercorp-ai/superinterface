import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { FirecrawlHandler } from '@prisma/client'
import { startTestHttpServer } from '../../../http/startTestHttpServer'

test('searchFirecrawl posts the handler body merged with the args to the Firecrawl v2 search API', async () => {
  const firecrawl = await startTestHttpServer({
    handle: ({ res }) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ success: true, data: { web: [] } }))
    },
  })
  // The Firecrawl SDK sends its requests to FIRECRAWL_API_URL when set. This
  // local server answers for it.
  process.env.FIRECRAWL_API_URL = firecrawl.url

  try {
    // Imported inside the test so the module's own statements are
    // attributed to the test that checks them.
    const { searchFirecrawl } = await import(
      '@/lib/functions/handleFunction/firecrawl/searchFirecrawl'
    )

    const result = await searchFirecrawl({
      firecrawlHandler: {
        apiKey: 'fc-test',
        body: { limit: 3, query: 'default' },
      } as unknown as FirecrawlHandler,
      args: { query: 'superinterface' },
    })

    assert.deepEqual(result, { web: [] })
    const [request] = firecrawl.requests
    assert.equal(request.method, 'POST')
    assert.equal(request.path, '/v2/search')
    assert.equal(request.headers.authorization, 'Bearer fc-test')
    const { origin, ...body } = JSON.parse(request.rawBody)
    assert.match(origin, /^js-sdk@/)
    assert.deepEqual(body, {
      limit: 3,
      query: 'superinterface',
    })
  } finally {
    delete process.env.FIRECRAWL_API_URL
    await firecrawl.close()
  }
})
