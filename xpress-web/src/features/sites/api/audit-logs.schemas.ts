import { z } from 'zod'

const apiKeySummarySchema = z.object({
  id: z.string(),
  description: z.string().nullable(),
  keyPreview: z.string().nullable(),
  revoked: z.boolean(),
})

export const auditActorSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('user'),
    userId: z.string().nullable(),
    email: z.string().nullable(),
    name: z.string().nullable(),
  }),
  z.object({ type: z.literal('api_key'), apiKey: apiKeySummarySchema }),
])

export const auditLogSchema = z.object({
  id: z.string(),
  createdAt: z.string().nullable(),
  actor: auditActorSchema,
  action: z.string(),
  resourceType: z.string(),
  resourceId: z.string().nullable(),
  resourceLabel: z.string().nullable(),
  details: z.record(z.string(), z.unknown()),
  changedFields: z.array(z.string()),
  request: z.object({ method: z.string().nullable(), path: z.string().nullable() }),
})

export type AuditLog = z.infer<typeof auditLogSchema>
export type AuditActor = z.infer<typeof auditActorSchema>

export const auditLogListResponseSchema = z.object({
  logs: z.array(auditLogSchema),
  pagination: z.object({
    page: z.number(),
    limit: z.number(),
    totalCount: z.number(),
    totalPages: z.number(),
    hasNextPage: z.boolean(),
  }),
})

export type AuditLogList = z.infer<typeof auditLogListResponseSchema>

export const auditFilterActorSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('user'), id: z.string(), email: z.string().nullable(), name: z.string().nullable() }),
  z.object({ type: z.literal('api_key'), id: z.string(), apiKey: apiKeySummarySchema }),
])

export type AuditFilterActor = z.infer<typeof auditFilterActorSchema>

export const auditLogFiltersResponseSchema = z.object({
  resourceTypes: z.array(z.string()),
  actions: z.array(z.string()),
  actors: z.array(auditFilterActorSchema),
})

export type AuditLogFilterOptions = z.infer<typeof auditLogFiltersResponseSchema>

/** Query sent to GET /sites/v1/audit-logs. Dates are ISO strings. */
export type AuditLogQuery = {
  page: number
  limit: number
  resourceType?: string
  resourceId?: string
  action?: string
  actorId?: string
  from?: string
  to?: string
}

export type ActivityResourceType = 'order' | 'product'

export const resourceActivityResponseSchema = z.object({
  logs: z.array(auditLogSchema),
  nextCursor: z.string().nullable(),
})

export type ResourceActivityPage = z.infer<typeof resourceActivityResponseSchema>
