import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { fetchDomainRenewalAlert } from '@/features/sites/api/domains.api'

export const useDomainRenewalAlert = (siteId: string) =>
  useQuery({
    queryKey: queryKeys.sites.domainRenewalAlert(siteId),
    queryFn: () => fetchDomainRenewalAlert(siteId),
  })
