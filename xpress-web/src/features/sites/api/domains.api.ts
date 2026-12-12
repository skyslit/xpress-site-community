import { client } from '@/lib/http/client'
import {
  addDomainResponseSchema,
  deleteDomainResponseSchema,
  domainRenewalAlertSchema,
  domainVerifyResponseSchema,
  purchasedDomainsResponseSchema,
  updateSlugResponseSchema,
} from './domains.schemas'

export const addCustomDomain = async (siteId: string, domain: string) => {
  const { data } = await client.post('/sites/v1/domains/add', { siteId, domain })
  return addDomainResponseSchema.parse(data)
}

export const verifyDomains = async (siteId: string) => {
  const { data } = await client.post('/sites/v1/domains/verify', { siteId })
  return domainVerifyResponseSchema.parse(data)
}

export const deleteCustomDomain = async (siteId: string, domain: string) => {
  const { data } = await client.post('/sites/v1/domains/delete', { siteId, domain })
  return deleteDomainResponseSchema.parse(data)
}

export const updateSiteSlug = async (siteId: string, slug: string) => {
  const { data } = await client.put('/sites/v1/domains/slug', { siteId, slug })
  return updateSlugResponseSchema.parse(data)
}

export const fetchDomainRenewalAlert = async (siteId: string) => {
  const { data } = await client.get('/sites/v1/domains/renewal-alert', {
    params: { siteId },
  })
  return domainRenewalAlertSchema.parse(data).domains
}

export const fetchPurchasedDomains = async (siteId: string) => {
  const { data } = await client.get('/sites/v1/purchased-domains', {
    params: { siteId },
  })
  return purchasedDomainsResponseSchema.parse(data).data
}
