import axios from 'axios'
import { apiBaseUrl } from '@/config/env'
import { TIMINGS } from '@/config/constants'
import { client } from '@/lib/http/client'
import type { SiteForm } from '../types'

/** Unauthenticated client for public form fill/submit. */
const publicClient = axios.create({
  baseURL: apiBaseUrl,
  timeout: TIMINGS.requestTimeoutMs,
  headers: { 'Content-Type': 'application/json' },
})

export const listFormBuilderForms = async (siteId: string) => {
  const { data } = await client.get<SiteForm[]>('/sites/v1/form-builder/forms', {
    params: { siteId },
  })
  return data
}

export const createFormBuilderForm = async (
  siteId: string,
  form: Pick<SiteForm, 'title' | 'description' | 'fields'>,
) => {
  const { data } = await client.post<SiteForm>('/sites/v1/form-builder/forms', {
    siteId,
    ...form,
  })
  return data
}

export const updateFormBuilderForm = async (
  siteId: string,
  form: SiteForm,
) => {
  const { data } = await client.put<SiteForm>(
    `/sites/v1/form-builder/forms/${form.id}`,
    { siteId, ...form },
  )
  return data
}

export const deleteFormBuilderForm = async (siteId: string, formId: string) => {
  const { data } = await client.delete(
    `/sites/v1/form-builder/forms/${formId}`,
    { data: { siteId } },
  )
  return data
}

export const fetchPublicForm = async (formId: string) => {
  const { data } = await publicClient.get<SiteForm>(
    `/public/v1/forms/${formId}`,
  )
  return data
}

export const submitPublicForm = async (payload: {
  formId: string
  formData: Record<string, unknown>
  clientIp?: string
  recaptchaToken: string
}) => {
  const { data } = await publicClient.post('/public/v1/form-submissions', payload)
  return data
}
