import { z } from 'zod'

const importIssueSchema = z.object({
  level: z.enum(['error', 'warning']),
  rowNumbers: z.array(z.number()),
  handle: z.string().optional(),
  message: z.string(),
})

const importGridColumnSchema = z.object({
  key: z.string(),
  label: z.string(),
})

export const productImportPreviewSchema = z.object({
  rowCount: z.number(),
  productCount: z.number(),
  columns: z.array(importGridColumnSchema),
  rows: z.array(z.object({ cells: z.record(z.string(), z.string()) })),
  errors: z.array(importIssueSchema),
  warnings: z.array(importIssueSchema),
  canImport: z.boolean(),
})

export type ProductImportPreview = z.infer<typeof productImportPreviewSchema>

export const productImportValidateResponseSchema = z.object({
  success: z.literal(true),
  preview: productImportPreviewSchema,
})

const importResultItemSchema = z.object({
  groupKey: z.string(),
  name: z.string(),
  handle: z.string(),
  productCode: z.string(),
  status: z.enum(['created', 'failed']),
  productId: z.string().optional(),
  message: z.string().optional(),
  sourceRowNumbers: z.array(z.number()),
})

export const productImportJobSchema = z.object({
  jobId: z.string(),
  siteId: z.string(),
  status: z.enum(['pending', 'processing', 'completed', 'failed']),
  createdAt: z.unknown().optional(),
  updatedAt: z.unknown().optional(),
  startedAt: z.unknown().optional(),
  finishedAt: z.unknown().optional(),
  totals: z.object({
    productsPlanned: z.number(),
    created: z.number(),
    failed: z.number(),
  }),
  results: z.array(importResultItemSchema),
  errorMessage: z.string().nullable().optional(),
})

export type ProductImportJob = z.infer<typeof productImportJobSchema>

export const productImportJobResponseSchema = z.object({
  success: z.literal(true),
  job: productImportJobSchema,
})

export const productImportActiveResponseSchema = z.object({
  success: z.literal(true),
  job: productImportJobSchema.nullable(),
})
