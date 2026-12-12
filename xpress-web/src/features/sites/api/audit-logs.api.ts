import { client } from '@/lib/http/client'
import {
  auditLogFiltersResponseSchema,
  auditLogListResponseSchema,
  resourceActivityResponseSchema,
  type ActivityResourceType,
  type ResourceActivityPage,
  type AuditLogFilterOptions,
  type AuditLogList,
  type AuditLogQuery,
} from './audit-logs.schemas'

export const fetchAuditLogs = async (siteId: string, query: AuditLogQuery): Promise<AuditLogList> => {
  const { data } = await client.get('/sites/v1/audit-logs', { params: { siteId, ...query } })
  return auditLogListResponseSchema.parse(data)
}

export const fetchAuditLogFilters = async (siteId: string): Promise<AuditLogFilterOptions> => {
  const { data } = await client.get('/sites/v1/audit-logs/filters', { params: { siteId } })
  return auditLogFiltersResponseSchema.parse(data)
}

export const fetchResourceActivity = async (
  siteId: string,
  resourceType: ActivityResourceType,
  resourceId: string,
  cursor: string | null,
  limit: number,
): Promise<ResourceActivityPage> => {
  const { data } = await client.get('/sites/v1/audit-logs/resource', {
    params: { siteId, resourceType, resourceId, limit, ...(cursor ? { cursor } : {}) },
  })
  return resourceActivityResponseSchema.parse(data)
}
