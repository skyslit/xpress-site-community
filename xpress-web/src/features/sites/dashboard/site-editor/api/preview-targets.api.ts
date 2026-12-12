import axios from 'axios'
import { client } from '@/lib/http/client'
import { createBuilderPreviewOpen } from '@/features/sites/api/site-builder.api'
import { normalizePreviewTargetKey } from '../lib/preview-target-key'

export async function claimPreviewTarget(params: {
  key: string
  siteId: string
  path: string
}): Promise<void> {
  const key = normalizePreviewTargetKey(params.key)

  let openUrl = ''
  try {
    const result = await createBuilderPreviewOpen(params.siteId, params.path)
    openUrl = result.openUrl
  } catch {
    throw new Error('Failed to create preview URL')
  }
  if (!openUrl) {
    throw new Error('Failed to create preview URL')
  }

  try {
    await client.patch(`/preview-targets/v1/${encodeURIComponent(key)}`, { openUrl })
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined
    if (status === 404) {
      throw new Error('This code is invalid or has expired')
    }
    if (status === 409) {
      throw new Error('This code has already been used')
    }
    throw new Error('Failed to send preview to the other device')
  }
}
