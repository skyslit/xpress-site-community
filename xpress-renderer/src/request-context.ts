import { AsyncLocalStorage } from 'async_hooks'

type RequestContext = {
  host: string
  site: any | null
  storeClosedPrivateMode: boolean
}

const requestContext = new AsyncLocalStorage<RequestContext>()

export function runWithRequestContext<T>(
  context: RequestContext,
  fn: () => T,
): T {
  return requestContext.run(context, fn)
}

export function getRequestCachedSite(host: string): any | null | undefined {
  const store = requestContext.getStore()
  if (!store || store.host !== host) return undefined
  return store.site
}

export function getStoreClosedPrivateMode(): boolean {
  return requestContext.getStore()?.storeClosedPrivateMode === true
}
