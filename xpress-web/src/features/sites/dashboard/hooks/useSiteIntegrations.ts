import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import type { SiteIntegrationKey } from '@/features/sites/lib/site-integrations'
import { INTEGRATION_META } from '@/features/sites/lib/site-integrations'
import {
  deleteIntegration,
  fetchCustomScripts,
  fetchGoogleMerchantIntegration,
  fetchGoogleMerchants,
  fetchGoogleMerchantSyncLogs,
  fetchIdIntegration,
  fetchIntegrationStatuses,
  fetchMetaBusinesses,
  fetchMetaCatalogs,
  fetchMetaCommerceIntegration,
  fetchMetaSyncLogs,
  putCustomScripts,
  putGoogleMerchantSync,
  putIdIntegration,
  putMetaCommerceSync,
  putWhatsAppIntegration,
  fetchWhatsAppIntegration,
} from '@/features/sites/api/site-integrations.api'
import type {
  GoogleMerchantPutBody,
  IdIntegrationPutBody,
  MetaCommercePutBody,
  WhatsAppIntegrationPutBody,
} from '@/features/sites/api/site-integrations.schemas'

const isIdKey = (key: SiteIntegrationKey) => INTEGRATION_META[key].kind === 'id'

export const useIntegrationStatuses = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.integrations.statuses(siteId ?? ''),
    queryFn: () => fetchIntegrationStatuses(siteId!),
    enabled: Boolean(siteId),
  })

export const useIdIntegration = (siteId: string | undefined, key: SiteIntegrationKey) =>
  useQuery({
    queryKey: queryKeys.integrations.detail(siteId ?? '', key),
    queryFn: () => fetchIdIntegration(siteId!, key),
    enabled: Boolean(siteId) && isIdKey(key),
  })

export const usePutIdIntegration = (siteId: string, key: SiteIntegrationKey) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: IdIntegrationPutBody) => putIdIntegration(siteId, key, body),
    onSuccess: (integration) => {
      queryClient.setQueryData(queryKeys.integrations.detail(siteId, key), integration)
      void queryClient.invalidateQueries({ queryKey: queryKeys.integrations.statuses(siteId) })
    },
  })
}

export const useWhatsAppIntegration = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.integrations.detail(siteId ?? '', 'whatsapp'),
    queryFn: () => fetchWhatsAppIntegration(siteId!),
    enabled: Boolean(siteId),
  })

export const usePutWhatsAppIntegration = (siteId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: WhatsAppIntegrationPutBody) => putWhatsAppIntegration(siteId, body),
    onSuccess: (integration) => {
      queryClient.setQueryData(queryKeys.integrations.detail(siteId, 'whatsapp'), integration)
    },
  })
}

export const useDisconnectIntegration = (siteId: string, key: SiteIntegrationKey) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => deleteIntegration(siteId, key),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.integrations.detail(siteId, key) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.integrations.statuses(siteId) })
      if (key === 'meta-cm') {
        void queryClient.invalidateQueries({ queryKey: queryKeys.integrations.metaBusinesses(siteId) })
      }
      if (key === 'gmc') {
        void queryClient.invalidateQueries({ queryKey: queryKeys.integrations.googleMerchants(siteId) })
      }
    },
  })
}

export const useMetaCommerceIntegration = (siteId: string | undefined, enabled = true) =>
  useQuery({
    queryKey: queryKeys.integrations.detail(siteId ?? '', 'meta-cm'),
    queryFn: () => fetchMetaCommerceIntegration(siteId!),
    enabled: Boolean(siteId) && enabled,
  })

export const usePutMetaCommerceSync = (siteId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: MetaCommercePutBody) => putMetaCommerceSync(siteId, body),
    onSuccess: (integration) => {
      queryClient.setQueryData(queryKeys.integrations.detail(siteId, 'meta-cm'), integration)
      void queryClient.invalidateQueries({ queryKey: queryKeys.integrations.statuses(siteId) })
    },
  })
}

export const useMetaBusinesses = (siteId: string | undefined, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.integrations.metaBusinesses(siteId ?? ''),
    queryFn: () => fetchMetaBusinesses(siteId!),
    enabled: Boolean(siteId) && enabled,
  })

export const useMetaCatalogs = (
  siteId: string | undefined,
  businessId: string | undefined,
  enabled: boolean,
) =>
  useQuery({
    queryKey: queryKeys.integrations.metaCatalogs(siteId ?? '', businessId ?? ''),
    queryFn: () => fetchMetaCatalogs(siteId!, businessId!),
    enabled: Boolean(siteId && businessId) && enabled,
  })

export const useMetaSyncLogs = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.integrations.syncLogs(siteId ?? '', 'meta-cm'),
    queryFn: () => fetchMetaSyncLogs(siteId!),
    enabled: Boolean(siteId),
  })

export const useGoogleMerchantIntegration = (siteId: string | undefined, enabled = true) =>
  useQuery({
    queryKey: queryKeys.integrations.detail(siteId ?? '', 'gmc'),
    queryFn: () => fetchGoogleMerchantIntegration(siteId!),
    enabled: Boolean(siteId) && enabled,
  })

export const usePutGoogleMerchantSync = (siteId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: GoogleMerchantPutBody) => putGoogleMerchantSync(siteId, body),
    onSuccess: (integration) => {
      queryClient.setQueryData(queryKeys.integrations.detail(siteId, 'gmc'), integration)
      void queryClient.invalidateQueries({ queryKey: queryKeys.integrations.statuses(siteId) })
    },
  })
}

export const useGoogleMerchants = (siteId: string | undefined, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.integrations.googleMerchants(siteId ?? ''),
    queryFn: () => fetchGoogleMerchants(siteId!),
    enabled: Boolean(siteId) && enabled,
  })

export const useGoogleMerchantSyncLogs = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.integrations.syncLogs(siteId ?? '', 'gmc'),
    queryFn: () => fetchGoogleMerchantSyncLogs(siteId!),
    enabled: Boolean(siteId),
  })

export const useCustomScripts = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.integrations.customScripts(siteId ?? ''),
    queryFn: () => fetchCustomScripts(siteId!),
    enabled: Boolean(siteId),
  })

export const usePutCustomScripts = (siteId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: { headScript?: string; bodyScript?: string }) =>
      putCustomScripts(siteId, body),
    onSuccess: (scripts) => {
      queryClient.setQueryData(queryKeys.integrations.customScripts(siteId), scripts)
    },
  })
}
