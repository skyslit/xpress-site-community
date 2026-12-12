import { z } from 'zod'

export { siteIdQuerySchema, serviceError } from '../store-coupons/schemas'

export const siteFilesListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
})

/** Site-owned file ids only (list/delete). */
export const siteFilesObjectIdQuerySchema = z.object({
  fileId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid file id'),
})

/** Read/crop may also target shared default images (`defl-{objectId}`). */
export const siteFilesFileIdQuerySchema = z.object({
  fileId: z.string().regex(/^(defl-)?[a-fA-F0-9]{24}$/, 'Invalid file id'),
})

const objectIdString = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid file id')

export const siteFilesDeleteBodySchema = z.object({
  fileIds: z.array(objectIdString).min(1).max(100),
  includeCrops: z.boolean().optional().default(false),
})
