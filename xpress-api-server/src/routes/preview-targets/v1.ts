import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  claimPreviewTarget,
  createPreviewTarget,
  getPreviewTarget,
  InvalidPreviewTargetOpenUrlError,
  PreviewTargetAlreadyClaimedError,
  PreviewTargetNotFoundError,
} from '../../services/preview-targets'

const router = express.Router()

const requireAuthenticatedUser = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authenticated' },
])

function getUserId(req: express.Request) {
  return (req as any).__xpressAccessResult?.tokenPayload?.userId as string | undefined
}

router.post('/', async (_req, res) => {
  try {
    const data = await createPreviewTarget()
    return res.json({ success: true, data })
  } catch (error) {
    console.error('Preview targets API error:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

router.get('/:key', async (req, res) => {
  try {
    const data = await getPreviewTarget(req.params.key)
    return res.json({ success: true, data })
  } catch (error) {
    if (error instanceof PreviewTargetNotFoundError) {
      return res.status(404).json({ error: error.message })
    }
    console.error('Preview targets API error:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

router.patch('/:key', requireAuthenticatedUser, async (req, res) => {
  try {
    const userId = getUserId(req)
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const data = await claimPreviewTarget({
      key: req.params.key,
      openUrl: req.body?.openUrl,
      userId,
    })
    return res.json({ success: true, data })
  } catch (error) {
    if (error instanceof PreviewTargetNotFoundError) {
      return res.status(404).json({ error: error.message })
    }
    if (error instanceof PreviewTargetAlreadyClaimedError) {
      return res.status(409).json({ error: error.message })
    }
    if (error instanceof InvalidPreviewTargetOpenUrlError) {
      return res.status(400).json({ error: error.message })
    }
    console.error('Preview targets API error:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

export default router
