import { z } from 'zod'

export const siteIdQuerySchema = z.object({
  siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId query parameter is required'),
})
