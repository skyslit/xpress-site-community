import { z } from 'zod'

export const POLICY_DOCUMENT_TYPES = ['privacy', 'terms', 'refund', 'shipping'] as const

export type PolicyDocumentType = (typeof POLICY_DOCUMENT_TYPES)[number]

export const policyDocumentTypeSchema = z.enum(POLICY_DOCUMENT_TYPES)

export const policyDocumentSchema = z.object({
  content: z.string().nullable(),
  isEnabled: z.boolean(),
})

export const putPolicyDocumentBodySchema = z.object({
  content: z.string(),
  isEnabled: z.boolean(),
})

export const policyTemplateResponseSchema = z.object({
  documentType: policyDocumentTypeSchema,
  template: z.string(),
})

export type PolicyDocument = z.infer<typeof policyDocumentSchema>
export type PutPolicyDocumentBody = z.infer<typeof putPolicyDocumentBodySchema>

export const isPolicyDocumentType = (value: string): value is PolicyDocumentType =>
  (POLICY_DOCUMENT_TYPES as readonly string[]).includes(value)
