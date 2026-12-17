type V0PageOptions = {
  fetchPageContent?: boolean
  onlyMainContent?: boolean
}

type V0SearchBody = {
  pageOptions?: V0PageOptions
  searchOptions?: Record<string, unknown>
  [key: string]: unknown
}

const scrapeOptions = ({ pageOptions }: { pageOptions: V0PageOptions }) => {
  if (pageOptions.fetchPageContent === false) return {}

  return {
    scrapeOptions: {
      formats: ['markdown'],
      onlyMainContent: pageOptions.onlyMainContent ?? false,
    },
  }
}

// Translates a handler body saved for the v0 search API into the v2 one.
// v0 scraped every result unless fetchPageContent was false and kept
// searchOptions apart. A body without v0 keys is already v2 and passes
// through.
export const firecrawlSearchBody = ({ body }: { body: unknown }) => {
  const { pageOptions, searchOptions, ...rest } = (body ?? {}) as V0SearchBody

  if (!pageOptions && !searchOptions) return rest

  return {
    ...searchOptions,
    ...scrapeOptions({ pageOptions: pageOptions ?? {} }),
    ...rest,
  }
}
