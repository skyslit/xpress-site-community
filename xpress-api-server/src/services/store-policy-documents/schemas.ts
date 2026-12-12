import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

export const POLICY_DOCUMENT_TYPES = ['privacy', 'terms', 'refund', 'shipping'] as const

export type PolicyDocumentType = (typeof POLICY_DOCUMENT_TYPES)[number]

export const policyDocumentTypeSchema = z.enum(POLICY_DOCUMENT_TYPES)

export const policyDocumentQuerySchema = siteIdQuerySchema.extend({
  documentType: policyDocumentTypeSchema,
})

export const putPolicyDocumentBodySchema = z.object({
  content: z.string(),
  isEnabled: z.boolean(),
})

export type PolicyDocument = {
  content: string | null
  isEnabled: boolean
}

export type PutPolicyDocumentInput = z.infer<typeof putPolicyDocumentBodySchema>
