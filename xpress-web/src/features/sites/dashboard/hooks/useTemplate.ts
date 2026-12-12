import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  fetchTemplate,
  fetchTemplates,
  updateTemplate,
} from '@/features/sites/api/template.api'
import type { Template } from '@/features/sites/api/template.schemas'

export const useTemplate = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.template.all(siteId ?? ''),
    queryFn: () => fetchTemplate(siteId!),
    enabled: Boolean(siteId),
  })

export const useUpdateTemplate = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (template: Pick<Template, 'templateId'>) =>
      updateTemplate(siteId, template),
    onSuccess: (template) => {
      queryClient.setQueryData(queryKeys.template.all(siteId), template)
    },
  })
}

export const useTemplates = (
  siteId: string | undefined,
  options?: { includePublic?: boolean },
) => {
  const includePublic = Boolean(options?.includePublic)
  return useQuery({
    queryKey: queryKeys.template.list(siteId ?? '', includePublic),
    queryFn: () => fetchTemplates(siteId!, { includePublic }),
    enabled: Boolean(siteId),
  })
}
