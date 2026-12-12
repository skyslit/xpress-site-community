import { ApiError, apiErrorMessage } from '@/lib/http/errors'

const REWRITES: Array<{ match: RegExp; message: string }> = [
  {
    match: /collection with this title already exists/i,
    message: 'A collection with this title already exists. Choose a different title.',
  },
  {
    match: /collection not found/i,
    message: 'This collection may have been removed.',
  },
  {
    match: /product is already in this collection/i,
    message: 'That product is already in this collection.',
  },
  {
    match: /product not found in collection/i,
    message: 'That product is no longer in this collection.',
  },
  {
    match: /title is required/i,
    message: 'Enter a collection title.',
  },
]

export const collectionsErrorMessage = (error: unknown, fallback: string): string => {
  const message = apiErrorMessage(error, fallback)
  if (!(error instanceof ApiError) || error.isNetworkError || !error.serverMessage) {
    return message
  }

  const rewrite = REWRITES.find(({ match }) => match.test(error.serverMessage!))
  return rewrite ? rewrite.message : message
}
