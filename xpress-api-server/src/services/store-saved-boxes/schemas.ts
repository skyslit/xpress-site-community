import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

export const saveSavedBoxBodySchema = z.object({
  name: z.string().optional(),
  lengthCm: z.coerce.number().positive('lengthCm must be a positive number'),
  breadthCm: z.coerce.number().positive('breadthCm must be a positive number'),
  heightCm: z.coerce.number().positive('heightCm must be a positive number'),
})
