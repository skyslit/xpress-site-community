import { z } from 'zod'

export const publishedTermsDocumentSchema = z.object({
  documentId: z.string(),
  title: z.string(),
  content: z.string(),
})

export const termsStatusDataSchema = z.object({
  needsAcceptance: z.boolean(),
  document: publishedTermsDocumentSchema.nullable(),
})

export const termsStatusResponseSchema = z.object({
  success: z.literal(true),
  data: termsStatusDataSchema,
})

export const termsAcceptResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    accepted: z.literal(true),
  }),
})

export type PublishedTermsDocument = z.infer<typeof publishedTermsDocumentSchema>
export type TermsStatusData = z.infer<typeof termsStatusDataSchema>
