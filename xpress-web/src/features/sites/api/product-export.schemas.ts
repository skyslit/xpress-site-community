import { z } from 'zod'

export const productExportJobSchema = z.object({
  jobId: z.string(),
  siteId: z.string(),
  status: z.enum(['pending', 'processing', 'completed', 'failed']),
  source: z.enum(['published', 'unpublished']),
  mode: z.enum(['all', 'selected']),
  createdAt: z.unknown().optional(),
  updatedAt: z.unknown().optional(),
  startedAt: z.unknown().optional(),
  finishedAt: z.unknown().optional(),
  totals: z.object({
    productsPlanned: z.number(),
    productsExported: z.number(),
    rowCount: z.number(),
  }),
  downloadReady: z.boolean().optional(),
  errorMessage: z.string().nullable().optional(),
})

export type ProductExportJob = z.infer<typeof productExportJobSchema>

export const productExportJobResponseSchema = z.object({
  success: z.literal(true),
  job: productExportJobSchema,
})

export const productExportActiveResponseSchema = z.object({
  success: z.literal(true),
  job: productExportJobSchema.nullable(),
})
