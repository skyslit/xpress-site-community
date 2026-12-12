import express from 'express'
import {
  buildGoogleMerchantConnectUrl,
  verifyGoogleMerchantConnect,
} from '../../services/site-integrations/google-merchant-oauth'
import { queryString, sendOauthVerifyResult } from './send-oauth-result'

const router = express.Router()

router.get('/connect', (req, res) => {
  const redirectUri = queryString(req.query.redirectUri) || ''
  const siteId = queryString(req.query.siteId) || ''

  if (!redirectUri || !siteId) {
    return res.status(400).json({ error: 'Redirect URI and site ID are required' })
  }

  const result = buildGoogleMerchantConnectUrl(redirectUri, siteId)
  if (typeof result !== 'string') {
    return res.status(result.status).json({ error: result.error })
  }

  return res.redirect(result)
})

router.get('/connect/verify', async (req, res) => {
  try {
    const result = await verifyGoogleMerchantConnect({
      code: queryString(req.query.code),
      state: queryString(req.query.state),
      oauthError: queryString(req.query.error),
      oauthErrorDescription: queryString(req.query.error_description),
    })
    return sendOauthVerifyResult(res, result)
  } catch (error) {
    console.error('google-merchant connect verify failed', error)
    return res
      .status(500)
      .json({ error: 'Failed to complete Google Merchant Center connection' })
  }
})

export default router
