import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  deleteSiteFiles,
  fetchSiteMediaUsage,
  listSiteFileCrops,
  listSiteFiles,
  searchStockPhotos,
  uploadSiteFile,
  type DeleteSiteFilesOptions,
  type UploadSiteFileOptions,
} from '@/features/sites/api/site-files.api'

const PAGE_SIZE = 50

export const useSiteMediaUsage = (siteId: string, enabled = true) =>
  useQuery({
    queryKey: queryKeys.siteMediaUsage.all(siteId),
    queryFn: () => fetchSiteMediaUsage(siteId),
    enabled: Boolean(siteId) && enabled,
  })

export const useSiteFilesLibrary = (siteId: string, enabled: boolean) =>
  useInfiniteQuery({
    queryKey: queryKeys.siteFiles.list(siteId),
    enabled,
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      listSiteFiles(siteId, { page: pageParam, limit: PAGE_SIZE }),
    getNextPageParam: (last) =>
      last.pagination.hasNextPage ? last.pagination.currentPage + 1 : undefined,
  })

export const useSiteFileCrops = (siteId: string, fileId: string | null) =>
  useQuery({
    queryKey: queryKeys.siteFiles.crops(siteId, fileId ?? ''),
    queryFn: () => listSiteFileCrops(siteId, fileId!),
    enabled: Boolean(fileId),
  })

export const useStockPhotos = (
  siteId: string,
  query: string,
  enabled: boolean,
) =>
  useQuery({
    queryKey: queryKeys.siteFiles.stockPhotos(siteId, query),
    queryFn: () => searchStockPhotos(siteId, query),
    enabled,
  })

export const useUploadSiteFile = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      file,
      options,
    }: {
      file: File
      options?: UploadSiteFileOptions
    }) => uploadSiteFile(siteId, file, options),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.siteFiles.all(siteId),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.siteMediaUsage.all(siteId),
      })
    },
  })
}

export const useDeleteSiteFiles = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (options: DeleteSiteFilesOptions) =>
      deleteSiteFiles(siteId, options),
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.siteFiles.all(siteId),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.siteMediaUsage.all(siteId),
      })
    },
  })
}
