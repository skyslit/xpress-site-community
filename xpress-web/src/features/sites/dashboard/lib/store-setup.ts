import type { QueryClient } from '@tanstack/react-query'
import { patchStoreSetup } from '@/features/sites/api/store-setup.api'
import type { StoreSetup, StoreSetupFlag } from '@/features/sites/api/store-setup.schemas'
import { queryKeys } from '@/lib/query/keys'
import type { SetupTask } from './store-dashboard.types'

export function buildSetupTasks(storeSetup: StoreSetup): SetupTask[] {
  return [
    {
      id: 'logo',
      title: 'Upload your business logo',
      stepNumber: 1,
      completed: storeSetup.logo,
      action: 'upload-logo',
    },
    {
      id: 'add-products',
      title: 'Add your first product',
      stepNumber: 2,
      completed: storeSetup.products,
      action: 'add-product',
    },
    {
      id: 'edit-website',
      title: 'Try customising your website',
      stepNumber: 3,
      completed: storeSetup.websiteCustomized,
      action: 'edit-website',
    },
    {
      id: 'share-site',
      title: 'Share your website!',
      stepNumber: 4,
      completed: storeSetup.shared,
      action: 'share',
    },
  ]
}

export function isStoreSetupComplete(storeSetup: StoreSetup): boolean {
  return Object.values(storeSetup).every(Boolean)
}

/** Fire-and-forget setup latch; no-ops if the flag is already true in cache. */
export function syncStoreSetupFlag(
  queryClient: QueryClient,
  siteId: string,
  flag: StoreSetupFlag,
) {
  const setupKey = queryKeys.storeSetup.all(siteId)
  if (queryClient.getQueryData<StoreSetup>(setupKey)?.[flag]) return

  void patchStoreSetup(siteId, { [flag]: true })
    .then((storeSetup) => {
      queryClient.setQueryData(setupKey, storeSetup)
    })
    .catch(() => {})
}
