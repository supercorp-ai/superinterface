import OpenAI from 'openai'
import {
  FirecrawlHandler,
  FirecrawlHandlerType,
  Assistant,
  Thread,
  LogRequestMethod,
  LogRequestRoute,
  LogLevel,
  type PrismaClient,
} from '@prisma/client'
import Firecrawl from '@mendable/firecrawl-js'
import type {
  CrawlOptions,
  ScrapeOptions,
  SearchRequest,
} from '@mendable/firecrawl-js'
import { omit } from 'radash'
import { createLog } from '@/lib/logs/createLog'
import { firecrawlSearchBody } from '@/lib/firecrawl/firecrawlSearchBody'
import { firecrawlExtractFormat } from '@/lib/firecrawl/firecrawlExtractFormat'

export const handleFirecrawl = async ({
  firecrawlHandler,
  toolCall,
  assistant,
  thread,
  prisma,
}: {
  firecrawlHandler: FirecrawlHandler
  toolCall: OpenAI.Beta.Threads.Runs.RequiredActionFunctionToolCall
  assistant: Assistant
  thread: Thread
  prisma: PrismaClient
}) => {
  let args

  try {
    args = JSON.parse(toolCall.function.arguments)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (e: any) {
    createLog({
      log: {
        requestMethod: LogRequestMethod.POST,
        requestRoute: LogRequestRoute.MESSAGES,
        level: LogLevel.ERROR,
        status: 400,
        message: `Failed parsing Firecrawl function arguments: ${e.message}`,
        workspaceId: assistant.workspaceId,
        assistantId: assistant.id,
        threadId: thread.id,
      },
      prisma,
    })

    return {
      tool_call_id: toolCall.id,
      output: 'Invalid arguments.',
    }
  }

  const firecrawl = new Firecrawl({ apiKey: firecrawlHandler.apiKey })

  if (firecrawlHandler.type === FirecrawlHandlerType.SCRAPE) {
    try {
      const result = await firecrawl.scrape(args.url, {
        ...firecrawlHandler.body,
        ...omit(args, ['url']),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        formats: (firecrawlHandler.body.formats as any) ?? ['markdown'],
      } as ScrapeOptions)

      return {
        tool_call_id: toolCall.id,
        output: JSON.stringify(result),
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (e: any) {
      createLog({
        log: {
          requestMethod: LogRequestMethod.POST,
          requestRoute: LogRequestRoute.MESSAGES,
          level: LogLevel.ERROR,
          status: 400,
          message: `Failed calling Firecrawl function: ${e.message}`,
          workspaceId: assistant.workspaceId,
          assistantId: assistant.id,
          threadId: thread.id,
        },
        prisma,
      })

      return {
        tool_call_id: toolCall.id,
        output: 'Function call failed.',
      }
    }
  } else if (firecrawlHandler.type === FirecrawlHandlerType.CRAWL) {
    try {
      const result = await firecrawl.crawl(args.url, {
        ...firecrawlHandler.body,
        ...omit(args, ['url']),
      } as CrawlOptions)

      return {
        tool_call_id: toolCall.id,
        output: JSON.stringify(result),
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (e: any) {
      createLog({
        log: {
          requestMethod: LogRequestMethod.POST,
          requestRoute: LogRequestRoute.MESSAGES,
          level: LogLevel.ERROR,
          status: 400,
          message: `Failed calling Firecrawl function: ${e.message}`,
          workspaceId: assistant.workspaceId,
          assistantId: assistant.id,
          threadId: thread.id,
        },
        prisma,
      })

      return {
        tool_call_id: toolCall.id,
        output: 'Function call failed.',
      }
    }
  } else if (firecrawlHandler.type === FirecrawlHandlerType.EXTRACT) {
    try {
      const result = await firecrawl.scrape(args.url, {
        ...omit(args, ['url', 'extract', 'formats']),
        formats: [firecrawlExtractFormat({ extract: args.extract })],
      } as ScrapeOptions)

      return {
        tool_call_id: toolCall.id,
        output: JSON.stringify(result),
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (e: any) {
      createLog({
        log: {
          requestMethod: LogRequestMethod.POST,
          requestRoute: LogRequestRoute.MESSAGES,
          level: LogLevel.ERROR,
          status: 400,
          message: `Failed calling Firecrawl function: ${e.message}`,
          workspaceId: assistant.workspaceId,
          assistantId: assistant.id,
          threadId: thread.id,
        },
        prisma,
      })

      return {
        tool_call_id: toolCall.id,
        output: 'Function call failed.',
      }
    }
  } else if (firecrawlHandler.type === FirecrawlHandlerType.SEARCH) {
    try {
      const { query, ...options } = {
        ...firecrawlSearchBody({ body: firecrawlHandler.body }),
        ...args,
      }
      const result = await firecrawl.search(
        query,
        options as Omit<SearchRequest, 'query'>,
      )

      return {
        tool_call_id: toolCall.id,
        output: JSON.stringify(result),
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (e: any) {
      createLog({
        log: {
          requestMethod: LogRequestMethod.POST,
          requestRoute: LogRequestRoute.MESSAGES,
          level: LogLevel.ERROR,
          status: 400,
          message: `Failed calling Firecrawl function: ${e.message}`,
          workspaceId: assistant.workspaceId,
          assistantId: assistant.id,
          threadId: thread.id,
        },
        prisma,
      })

      return {
        tool_call_id: toolCall.id,
        output: 'Function call failed.',
      }
    }
  } else {
    createLog({
      log: {
        requestMethod: LogRequestMethod.POST,
        requestRoute: LogRequestRoute.MESSAGES,
        level: LogLevel.ERROR,
        status: 400,
        message: `Invalid Firecrawl handler type: ${firecrawlHandler.type}`,
        workspaceId: assistant.workspaceId,
        assistantId: assistant.id,
        threadId: thread.id,
      },
      prisma,
    })

    return {
      tool_call_id: toolCall.id,
      output: JSON.stringify({
        success: false,
        message: 'Invalid Firecrawl handler type',
      }),
    }
  }
}
