import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  fetchPolicyDocument,
  fetchPolicyTemplate,
  updatePolicyDocument,
} from '@/features/sites/api/policy-documents.api'
import type {
  PolicyDocumentType,
  PutPolicyDocumentBody,
} from '@/features/sites/api/policy-documents.schemas'

export const usePolicyDocument = (
  siteId: string | undefined,
  documentType: PolicyDocumentType | undefined,
) =>
  useQuery({
    queryKey: queryKeys.policyDocuments.detail(siteId ?? '', documentType ?? ''),
    queryFn: () => fetchPolicyDocument(siteId!, documentType!),
    enabled: Boolean(siteId && documentType),
  })

export const useUpdatePolicyDocument = (
  siteId: string,
  documentType: PolicyDocumentType,
) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: PutPolicyDocumentBody) =>
      updatePolicyDocument(siteId, documentType, body),
    onSuccess: (document) => {
      queryClient.setQueryData(queryKeys.policyDocuments.detail(siteId, documentType), document)
    },
  })
}

export const useFetchPolicyTemplate = (
  siteId: string,
  documentType: PolicyDocumentType,
) =>
  useMutation({
    mutationFn: () => fetchPolicyTemplate(siteId, documentType),
  })
