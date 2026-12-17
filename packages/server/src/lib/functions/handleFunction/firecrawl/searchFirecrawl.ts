import type { SearchRequest } from '@mendable/firecrawl-js'
import type { FirecrawlCall } from './types'
import { firecrawlApp } from './firecrawlApp'
import { searchBody } from './searchBody'

// Searches through the Firecrawl v2 search API with the handler's options,
// translated from v0 where saved that way, merged with the model's.
export const searchFirecrawl = ({ firecrawlHandler, args }: FirecrawlCall) => {
  const firecrawl = firecrawlApp({ firecrawlHandler })

  const { query, ...options } = {
    ...searchBody({ body: firecrawlHandler.body }),
    ...args,
  }

  return firecrawl.search(
    query as string,
    options as Omit<SearchRequest, 'query'>,
  )
}
