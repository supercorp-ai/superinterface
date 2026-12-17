import type { FirecrawlHandler } from '@prisma/client'
import Firecrawl from '@mendable/firecrawl-js'

// A Firecrawl v2 SDK client authenticated with the handler's API key.
export const firecrawlApp = ({
  firecrawlHandler: { apiKey },
}: {
  firecrawlHandler: FirecrawlHandler
}) => new Firecrawl({ apiKey })
