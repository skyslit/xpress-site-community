import express from 'express'
import { buildInstagramConnectUrl, verifyInstagramConnect } from '../../services/instagram/oauth'
import {
  enqueueInstagramWebhook,
  isValidInstagramWebhookSignature,
  verifyInstagramWebhook,
} from '../../services/instagram/webhook'
import { queryString, sendOauthVerifyResult } from './send-oauth-result'

const router = express.Router()

/** Browser OAuth entry for web and Expo. Return URL is allowlisted in signed state. */
router.get('/connect', (req, res) => {
  const redirectUri = queryString(req.query.redirectUri) || ''
  const siteId = queryString(req.query.siteId) || ''

  if (!redirectUri || !siteId) {
    return res.status(400).json({ error: 'Redirect URI and site ID are required' })
  }

  const result = buildInstagramConnectUrl(redirectUri, siteId)
  if (typeof result !== 'string') {
    return res.status(result.status).json({ error: result.error })
  }

  return res.redirect(result)
})

router.get('/connect/verify', async (req, res) => {
  try {
    const result = await verifyInstagramConnect({
      code: queryString(req.query.code),
      state: queryString(req.query.state),
    })
    return sendOauthVerifyResult(res, result)
  } catch (error) {
    console.error('instagram connect verify failed', error)
    return res.status(500).json({ error: 'Failed to complete Instagram connection' })
  }
})

router.get('/webhook', (req, res) => {
  const result = verifyInstagramWebhook({
    challenge: queryString(req.query['hub.challenge']),
    mode: queryString(req.query['hub.mode']),
    verifyToken: queryString(req.query['hub.verify_token']),
  })
  if (result.ok === false) {
    return res.status(result.status).json({ error: result.error })
  }
  return res.status(200).type('text/plain').send(result.challenge)
})

router.post('/webhook', async (req, res) => {
  const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody
  const signature = req.header('x-hub-signature-256')
  if (!isValidInstagramWebhookSignature(rawBody, signature)) {
    return res.status(401).json({ error: 'Invalid webhook signature' })
  }

  try {
    const body = await enqueueInstagramWebhook(req.body)
    return res.status(200).json(body)
  } catch (error) {
    console.error('instagram webhook enqueue failed', error)
    return res.status(500).json({ error: 'Failed to process webhook' })
  }
})

router.delete('/webhook', (_req, res) => {
  return res.status(200).json({ message: 'Webhook received' })
})

export default router
