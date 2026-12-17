import type { JsonFormat } from '@mendable/firecrawl-js'

type ExtractOptions = {
  prompt?: string
  schema?: Record<string, unknown>
}

const DEFAULT_PROMPT = 'Extract the main structured data from the page.'

// The v2 json format for the model's extract options, which the v1 API took
// as an extract format with an extract object. v2 needs a prompt or a schema,
// so a call with neither asks for the page's main data.
export const firecrawlExtractFormat = ({
  extract,
}: {
  extract: unknown
}): JsonFormat => {
  const { prompt, schema } = (extract ?? {}) as ExtractOptions

  if (!prompt && !schema) return { type: 'json', prompt: DEFAULT_PROMPT }

  return {
    type: 'json',
    ...(prompt ? { prompt } : {}),
    ...(schema ? { schema } : {}),
  }
}
