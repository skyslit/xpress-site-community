import { applySession } from '@/lib/http/refresh'

export type FormBuilderUrlParams = {
  siteId: string
  accessToken: string
  refreshToken: string
}

export const readFormBuilderUrlParams = (
  search: URLSearchParams,
): FormBuilderUrlParams => ({
  siteId: search.get('siteId')?.trim() ?? '',
  accessToken: search.get('accessToken')?.trim() ?? '',
  refreshToken: search.get('refreshToken')?.trim() ?? '',
})

/** Applies query tokens when present. */
export const bootstrapFormBuilderSession = (
  params: Pick<FormBuilderUrlParams, 'accessToken' | 'refreshToken'>,
) => {
  if (!params.accessToken || !params.refreshToken) return
  applySession(params.accessToken, params.refreshToken)
}
