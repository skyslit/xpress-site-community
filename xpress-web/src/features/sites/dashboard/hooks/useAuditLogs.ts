import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { fetchAuditLogFilters, fetchAuditLogs, fetchResourceActivity } from '../../api/audit-logs.api'
import type { ActivityResourceType, AuditLogQuery } from '../../api/audit-logs.schemas'

export const useAuditLogs = (siteId: string, query: AuditLogQuery) =>
  useQuery({
    queryKey: queryKeys.auditLogs.list(siteId, query),
    queryFn: () => fetchAuditLogs(siteId, query),
    enabled: Boolean(siteId),
    placeholderData: keepPreviousData,
  })

export const useAuditLogFilters = (siteId: string) =>
  useQuery({
    queryKey: queryKeys.auditLogs.filters(siteId),
    queryFn: () => fetchAuditLogFilters(siteId),
    enabled: Boolean(siteId),
    staleTime: 60_000,
  })

/** One order's or product's history, newest first, a page at a time. */
export const useResourceActivity = (
  siteId: string,
  resourceType: ActivityResourceType,
  resourceId: string,
  pageSize = 10,
) =>
  useInfiniteQuery({
    queryKey: queryKeys.auditLogs.resource(siteId, resourceType, resourceId),
    queryFn: ({ pageParam }) => fetchResourceActivity(siteId, resourceType, resourceId, pageParam, pageSize),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(siteId && resourceId),
  })
