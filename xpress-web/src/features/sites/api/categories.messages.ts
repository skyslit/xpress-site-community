import { ApiError, apiErrorMessage } from '@/lib/http/errors'

const REWRITES: Array<{ match: RegExp; message: string }> = [
  {
    match: /category with this title already exists/i,
    message: 'A category with this title already exists. Choose a different title.',
  },
  {
    match: /category not found/i,
    message: 'This category may have been removed.',
  },
  {
    match: /product is already in this category/i,
    message: 'That product is already in this category.',
  },
  {
    match: /product not found in category/i,
    message: 'That product is no longer in this category.',
  },
  {
    match: /title is required/i,
    message: 'Enter a category title.',
  },
]

export const categoriesErrorMessage = (error: unknown, fallback: string): string => {
  const message = apiErrorMessage(error, fallback)
  if (!(error instanceof ApiError) || error.isNetworkError || !error.serverMessage) {
    return message
  }

  const rewrite = REWRITES.find(({ match }) => match.test(error.serverMessage!))
  return rewrite ? rewrite.message : message
}
