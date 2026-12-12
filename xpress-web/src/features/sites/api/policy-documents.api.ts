import { client } from '@/lib/http/client'
import {
  policyDocumentSchema,
  policyTemplateResponseSchema,
  type PolicyDocument,
  type PolicyDocumentType,
  type PutPolicyDocumentBody,
} from './policy-documents.schemas'

export const fetchPolicyDocument = async (
  siteId: string,
  documentType: PolicyDocumentType,
): Promise<PolicyDocument> => {
  const { data } = await client.get('/sites/v1/store/policy-documents', {
    params: { siteId, documentType },
  })
  return policyDocumentSchema.parse(data)
}

export const updatePolicyDocument = async (
  siteId: string,
  documentType: PolicyDocumentType,
  body: PutPolicyDocumentBody,
): Promise<PolicyDocument> => {
  const { data } = await client.put('/sites/v1/store/policy-documents', body, {
    params: { siteId, documentType },
  })
  return policyDocumentSchema.parse(data)
}

export const fetchPolicyTemplate = async (
  siteId: string,
  documentType: PolicyDocumentType,
): Promise<string> => {
  const { data } = await client.get('/sites/v1/store/policy-templates', {
    params: { siteId, documentType },
  })
  return policyTemplateResponseSchema.parse(data).template
}
