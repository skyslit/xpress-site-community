import { client } from '@/lib/http/client'
import {
  termsAcceptResponseSchema,
  termsStatusResponseSchema,
  type TermsStatusData,
} from './terms.schemas'

export const fetchTermsStatus = async (): Promise<TermsStatusData> => {
  const { data } = await client.get('/legal/v1/terms/status')
  return termsStatusResponseSchema.parse(data).data
}

export const acceptTerms = async (documentId: string) => {
  const { data } = await client.post('/legal/v1/terms/accept', {
    documentId,
    deviceType: 'web',
  })
  return termsAcceptResponseSchema.parse(data).data
}
