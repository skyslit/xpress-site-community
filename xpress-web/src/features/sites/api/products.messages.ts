import { ApiError, apiErrorMessage } from '@/lib/http/errors'

const REWRITES: Array<{ match: RegExp; message: string }> = [
  {
    match: /product code is already used/i,
    message: 'This product code is already used by another product. Choose a different SKU.',
  },
  {
    match: /name is required/i,
    message: 'Product name is required.',
  },
  {
    match: /price must be/i,
    message: 'Enter a valid price.',
  },
  {
    match: /slug already exists/i,
    message: 'This URL slug is already taken.',
  },
  {
    match: /cannot be published right now/i,
    message: 'This product cannot be published right now. Please contact support.',
  },
  {
    match: /digital assets can only be saved/i,
    message: 'Download links can only be saved for digital products.',
  },
  {
    match: /already attached to another variant group/i,
    message: 'This product is already linked in another variant group.',
  },
]

export const productsErrorMessage = (error: unknown, fallback: string): string => {
  const message = apiErrorMessage(error, fallback)
  if (!(error instanceof ApiError) || error.isNetworkError || !error.serverMessage) {
    return message
  }

  const rewrite = REWRITES.find(({ match }) => match.test(error.serverMessage!))
  return rewrite ? rewrite.message : message
}
