import { omit } from 'radash'
import type { ScrapeOptions } from '@mendable/firecrawl-js'
import type { FirecrawlCall } from './types'
import { firecrawlApp } from './firecrawlApp'
import { splitUrlArgs } from './splitUrlArgs'
import { extractFormat } from './extractFormat'

// Extracts from the URL through a scrape in the json format, with the
// model's options only.
export const extractFirecrawl = ({ firecrawlHandler, args }: FirecrawlCall) => {
  const { url, options } = splitUrlArgs({ args })
  const firecrawl = firecrawlApp({ firecrawlHandler })

  return firecrawl.scrape(url, {
    ...omit(options, ['extract', 'formats']),
    formats: [extractFormat({ extract: options.extract })],
  } as ScrapeOptions)
}
