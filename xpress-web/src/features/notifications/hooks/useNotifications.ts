import { useMemo } from 'react'
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  fetchLastUserChecked,
  fetchNotifications,
  markNotificationsAsChecked,
} from '../api/notifications.api'
import { getUnseenNotificationIds, groupNotifications } from '../lib/group-notifications'

export function useNotifications(siteId: string) {
  const queryClient = useQueryClient()

  const listQuery = useInfiniteQuery({
    queryKey: queryKeys.notifications.list(siteId),
    enabled: Boolean(siteId),
    initialPageParam: 1,
    queryFn: ({ pageParam }) => fetchNotifications(siteId, pageParam),
    getNextPageParam: (last) =>
      last.pagination.hasMore ? last.pagination.currentPage + 1 : undefined,
  })

  const lastCheckedQuery = useQuery({
    queryKey: queryKeys.notifications.lastChecked(siteId),
    queryFn: () => fetchLastUserChecked(siteId),
    enabled: Boolean(siteId),
  })

  const markCheckedMutation = useMutation({
    mutationFn: () => markNotificationsAsChecked(siteId),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.notifications.lastChecked(siteId), data)
    },
  })

  const notifications = useMemo(
    () => listQuery.data?.pages.flatMap((page) => page.notifications) ?? [],
    [listQuery.data],
  )

  const lastUserChecked = lastCheckedQuery.data?.lastUserChecked

  const unseenIds = useMemo(() => {
    if (!lastUserChecked) return new Set<string>()
    return getUnseenNotificationIds(notifications, lastUserChecked)
  }, [notifications, lastUserChecked])

  const sections = useMemo(
    () => groupNotifications(notifications, unseenIds),
    [notifications, unseenIds],
  )

  return {
    sections,
    unseenIds,
    badgeCount: unseenIds.size,
    isPending: listQuery.isPending || lastCheckedQuery.isPending,
    isError: listQuery.isError || lastCheckedQuery.isError,
    isFetchingNextPage: listQuery.isFetchingNextPage,
    hasNextPage: listQuery.hasNextPage,
    refetch: () => Promise.all([listQuery.refetch(), lastCheckedQuery.refetch()]),
    fetchNextPage: listQuery.fetchNextPage,
    markAsChecked: markCheckedMutation.mutateAsync,
  }
}
