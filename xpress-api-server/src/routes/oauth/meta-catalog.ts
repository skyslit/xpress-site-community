import express from 'express'
import {
  buildMetaCatalogConnectUrl,
  verifyMetaCatalogConnect,
} from '../../services/site-integrations/meta-oauth'
import { queryString, sendOauthVerifyResult } from './send-oauth-result'

const router = express.Router()

router.get('/connect', (req, res) => {
  const redirectUri = queryString(req.query.redirectUri) || ''
  const siteId = queryString(req.query.siteId) || ''

  if (!redirectUri || !siteId) {
    return res.status(400).json({ error: 'Redirect URI and site ID are required' })
  }

  const result = buildMetaCatalogConnectUrl(redirectUri, siteId)
  if (typeof result !== 'string') {
    return res.status(result.status).json({ error: result.error })
  }

  return res.redirect(result)
})

router.get('/connect/verify', async (req, res) => {
  try {
    const result = await verifyMetaCatalogConnect({
      code: queryString(req.query.code),
      state: queryString(req.query.state),
      oauthError: queryString(req.query.error),
      oauthErrorDescription: queryString(req.query.error_description),
    })
    return sendOauthVerifyResult(res, result)
  } catch (error) {
    console.error('meta-catalog connect verify failed', error)
    return res.status(500).json({ error: 'Failed to complete Meta Catalog connection' })
  }
})

export default router
