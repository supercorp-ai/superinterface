import assert from 'node:assert'
import { after, before, describe, it } from 'node:test'
import {
  FirecrawlHandlerType,
  HandlerType,
  ReplicateHandlerType,
} from '@prisma/client'
import { createTestFunction } from '../../lib/functions/createTestFunction'
import { runFakeToolCalls } from '../../lib/functions/runFakeToolCalls'
import { startTestHttpServer } from '../../lib/http/startTestHttpServer'
import { redirectGlobalFetch } from '../../lib/http/redirectGlobalFetch'
import { waitForAssistantLog } from '../../lib/logs/waitForAssistantLog'
import { assertRunLog } from '../../lib/logs/assertRunLog'
import type { FakeLlmToolCall } from '../../lib/llm/startFakeLlm'

type Reply = { status: number; body: unknown }

const runFirecrawl = async ({
  type,
  args,
  body = {},
  apiKey = 'fc-test',
}: {
  type: FirecrawlHandlerType
  args: FakeLlmToolCall['arguments']
  body?: Record<string, unknown>
  apiKey?: string
}) =>
  runFakeToolCalls({
    toolCalls: [{ name: 'crawl_site', arguments: args }],
    setup: async ({ assistant }) => {
      await createTestFunction({
        assistantId: assistant.id,
        openapiSpec: { name: 'crawl_site', parameters: {} },
        handler: {
          type: HandlerType.FIRECRAWL,
          firecrawlHandler: {
            create: {
              type,
              apiKey,
              body: body as PrismaJson.FirecrawlHandlerBody,
            },
          },
        },
      })
    },
  })

const runReplicate = async ({
  args,
  identifier,
}: {
  args: FakeLlmToolCall['arguments']
  identifier: string
}) =>
  runFakeToolCalls({
    toolCalls: [{ name: 'make_image', arguments: args }],
    setup: async ({ assistant }) => {
      await createTestFunction({
        assistantId: assistant.id,
        openapiSpec: { name: 'make_image', parameters: {} },
        handler: {
          type: HandlerType.REPLICATE,
          replicateHandler: {
            create: {
              type: ReplicateHandlerType.RUN,
              identifier,
              apiKey: 'r8-test',
              body: {
                input: { width: 512 },
              } as unknown as PrismaJson.ReplicateHandlerBody,
            },
          },
        },
      })
    },
  })

describe('FIRECRAWL function handler', () => {
  // The Firecrawl SDK sends its requests to FIRECRAWL_API_URL when set. This
  // local server answers for it.
  let firecrawl: Awaited<ReturnType<typeof startTestHttpServer>>
  let replies: Record<string, Reply> = {}

  before(async () => {
    firecrawl = await startTestHttpServer({
      handle: ({ request, res }) => {
        const reply = replies[`${request.method} ${request.path}`] ?? {
          status: 404,
          body: { success: false, error: 'not found' },
        }
        res.writeHead(reply.status, { 'content-type': 'application/json' })
        res.end(JSON.stringify(reply.body))
      },
    })
    process.env.FIRECRAWL_API_URL = firecrawl.url
  })

  after(async () => {
    delete process.env.FIRECRAWL_API_URL
    await firecrawl.close()
  })

  // The SDK stamps its version as origin into every request body.
  const lastBody = () => {
    const { origin, ...body } = JSON.parse(firecrawl.requests.at(-1)!.rawBody)
    assert.match(origin, /^js-sdk@/)
    return body
  }

  it('scrapes with handler body defaults merged with model args', async () => {
    replies = {
      'POST /v2/scrape': {
        status: 200,
        body: { success: true, data: { markdown: '# Page' } },
      },
    }

    const result = await runFirecrawl({
      type: FirecrawlHandlerType.SCRAPE,
      args: { url: 'https://example.com', waitFor: 100 },
      body: { formats: ['html'], onlyMainContent: true },
    })

    assert.deepStrictEqual(JSON.parse(result.toolOutputs[0]), {
      markdown: '# Page',
    })
    const request = firecrawl.requests.at(-1)!
    assert.strictEqual(request.headers.authorization, 'Bearer fc-test')
    assert.deepStrictEqual(lastBody(), {
      url: 'https://example.com',
      formats: ['html'],
      onlyMainContent: true,
      waitFor: 100,
    })
  })

  it('scrapes markdown when the handler body has no formats', async () => {
    replies = {
      'POST /v2/scrape': {
        status: 200,
        body: { success: true, data: { markdown: 'md' } },
      },
    }

    await runFirecrawl({
      type: FirecrawlHandlerType.SCRAPE,
      args: { url: 'https://example.com' },
    })

    assert.deepStrictEqual(lastBody(), {
      url: 'https://example.com',
      formats: ['markdown'],
    })
  })

  it('reports scrape failures', async () => {
    replies = {
      'POST /v2/scrape': {
        status: 500,
        body: { success: false, error: 'scrape broke' },
      },
    }

    const result = await runFirecrawl({
      type: FirecrawlHandlerType.SCRAPE,
      args: { url: 'https://example.com' },
    })

    assert.deepStrictEqual(result.toolOutputs, ['Function call failed.'])
    await assertRunLog({
      assistant: result.assistant,
      status: 400,
      message: 'Failed calling Firecrawl function: scrape broke',
    })
  })

  it('crawls and waits for the crawl job to complete', async () => {
    replies = {
      'POST /v2/crawl': { status: 200, body: { success: true, id: 'crawl-1' } },
      'GET /v2/crawl/crawl-1': {
        status: 200,
        body: {
          success: true,
          status: 'completed',
          data: [{ markdown: 'one' }],
        },
      },
    }

    const result = await runFirecrawl({
      type: FirecrawlHandlerType.CRAWL,
      args: { url: 'https://example.com', limit: 2 },
      body: { maxDiscoveryDepth: 1 },
    })

    assert.deepStrictEqual(JSON.parse(result.toolOutputs[0]), {
      id: 'crawl-1',
      status: 'completed',
      completed: 0,
      total: 0,
      next: null,
      data: [{ markdown: 'one' }],
    })
    const crawlRequest = firecrawl.requests.find(
      ({ method, path }) => method === 'POST' && path === '/v2/crawl',
    )!
    const { origin, ...crawlBody } = JSON.parse(crawlRequest.rawBody)
    assert.match(origin, /^js-sdk@/)
    assert.deepStrictEqual(crawlBody, {
      url: 'https://example.com',
      maxDiscoveryDepth: 1,
      limit: 2,
    })
  })

  it('reports crawl failures', async () => {
    replies = {
      'POST /v2/crawl': {
        status: 400,
        body: { success: false, error: 'crawl broke' },
      },
    }

    const result = await runFirecrawl({
      type: FirecrawlHandlerType.CRAWL,
      args: { url: 'https://example.com' },
    })

    assert.deepStrictEqual(result.toolOutputs, ['Function call failed.'])
    await assertRunLog({
      assistant: result.assistant,
      status: 400,
      message: 'Failed calling Firecrawl function: crawl broke',
    })
  })

  it('extracts using the scrape endpoint with the json format', async () => {
    replies = {
      'POST /v2/scrape': {
        status: 200,
        body: { success: true, data: { json: { title: 'Hi' } } },
      },
    }

    const result = await runFirecrawl({
      type: FirecrawlHandlerType.EXTRACT,
      args: { url: 'https://example.com', extract: { prompt: 'title' } },
      body: { ignored: true },
    })

    assert.deepStrictEqual(JSON.parse(result.toolOutputs[0]), {
      json: { title: 'Hi' },
    })
    assert.deepStrictEqual(lastBody(), {
      url: 'https://example.com',
      formats: [{ type: 'json', prompt: 'title' }],
    })
  })

  it('extracts the main data when the model gives no prompt', async () => {
    replies = {
      'POST /v2/scrape': {
        status: 200,
        body: { success: true, data: { json: { title: 'Hi' } } },
      },
    }

    await runFirecrawl({
      type: FirecrawlHandlerType.EXTRACT,
      args: { url: 'https://example.com' },
    })

    assert.deepStrictEqual(lastBody(), {
      url: 'https://example.com',
      formats: [
        {
          type: 'json',
          prompt: 'Extract the main structured data from the page.',
        },
      ],
    })
  })

  it('reports extract failures', async () => {
    replies = {
      'POST /v2/scrape': {
        status: 402,
        body: { success: false, error: 'no credits' },
      },
    }

    const result = await runFirecrawl({
      type: FirecrawlHandlerType.EXTRACT,
      args: { url: 'https://example.com', extract: { prompt: 'title' } },
    })

    assert.deepStrictEqual(result.toolOutputs, ['Function call failed.'])
    await assertRunLog({
      assistant: result.assistant,
      status: 400,
      message: 'Failed calling Firecrawl function: no credits',
    })
  })

  it('searches through the Firecrawl search endpoint', async () => {
    replies = {
      'POST /v2/search': {
        status: 200,
        body: {
          success: true,
          data: { web: [{ url: 'https://example.com' }] },
        },
      },
    }

    const result = await runFirecrawl({
      type: FirecrawlHandlerType.SEARCH,
      args: { query: 'superinterface' },
      body: {
        pageOptions: { fetchPageContent: true },
        searchOptions: { limit: 2 },
      },
    })

    assert.deepStrictEqual(JSON.parse(result.toolOutputs[0]), {
      web: [{ url: 'https://example.com' }],
    })
    const request = firecrawl.requests.at(-1)!
    assert.strictEqual(request.path, '/v2/search')
    assert.strictEqual(request.headers.authorization, 'Bearer fc-test')
    // The v0 body saved on the handler goes out translated to v2.
    assert.deepStrictEqual(lastBody(), {
      query: 'superinterface',
      limit: 2,
      scrapeOptions: { formats: ['markdown'], onlyMainContent: false },
    })
  })

  it('reports search failures', async () => {
    replies = {
      'POST /v2/search': {
        status: 402,
        body: { success: false, error: 'no credits' },
      },
    }

    const result = await runFirecrawl({
      type: FirecrawlHandlerType.SEARCH,
      args: { query: 'superinterface' },
      body: { pageOptions: { fetchPageContent: false } },
    })

    assert.deepStrictEqual(result.toolOutputs, ['Function call failed.'])
    await assertRunLog({
      assistant: result.assistant,
      status: 400,
      message: 'Failed calling Firecrawl function: no credits',
    })
  })

  it('rejects invalid JSON arguments', async () => {
    const result = await runFirecrawl({
      type: FirecrawlHandlerType.SCRAPE,
      args: '{nope',
    })

    assert.deepStrictEqual(result.toolOutputs, ['Invalid arguments.'])
    await assertRunLog({
      assistant: result.assistant,
      status: 400,
      message:
        "Failed parsing Firecrawl function arguments: Expected property name or '}' in JSON at position 1 (line 1 column 2)",
    })
  })
})

describe('REPLICATE function handler', () => {
  it('runs the model and returns its output', async () => {
    // The Replicate SDK uses global fetch against https://api.replicate.com.
    const replicate = await startTestHttpServer({
      handle: ({ res }) => {
        res.writeHead(201, { 'content-type': 'application/json' })
        res.end(
          JSON.stringify({
            id: 'prediction-1',
            status: 'succeeded',
            output: ['https://replicate.delivery/cat.png'],
            error: null,
          }),
        )
      },
    })
    const redirect = redirectGlobalFetch({
      from: 'https://api.replicate.com',
      to: replicate.url,
    })

    try {
      const result = await runReplicate({
        args: { input: { prompt: 'a cat' } },
        identifier: 'owner/model',
      })

      assert.deepStrictEqual(JSON.parse(result.toolOutputs[0]), [
        'https://replicate.delivery/cat.png',
      ])
      const [request] = replicate.requests
      assert.strictEqual(request.path, '/v1/models/owner/model/predictions')
      assert.strictEqual(request.headers.authorization, 'Bearer r8-test')
      assert.deepStrictEqual(JSON.parse(request.rawBody).input, {
        width: 512,
        prompt: 'a cat',
      })
    } finally {
      redirect.restore()
      await replicate.close()
    }
  })

  it('reports run failures', async () => {
    // The Replicate SDK has no base URL override, so only failures that
    // happen before a request (an invalid model identifier) are reachable.
    const result = await runReplicate({
      args: { prompt: 'a cat' },
      identifier: 'not a model identifier',
    })

    assert.deepStrictEqual(result.toolOutputs, ['Function call failed.'])
    await waitForAssistantLog({
      assistantId: result.assistant.id,
      match: ({ message }) =>
        message.startsWith('Failed calling Replicate RUN function:') &&
        message.includes('Invalid reference to model version'),
    })
  })

  it('rejects invalid JSON arguments', async () => {
    const result = await runReplicate({
      args: '{nope',
      identifier: 'owner/model',
    })

    assert.deepStrictEqual(result.toolOutputs, ['Invalid arguments.'])
    await waitForAssistantLog({
      assistantId: result.assistant.id,
      match: ({ message }) =>
        message.startsWith('Failed parsing Replicate function arguments:'),
    })
  })
})
