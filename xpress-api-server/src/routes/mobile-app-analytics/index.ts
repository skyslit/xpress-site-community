import express from 'express'
import moment from 'moment'
import { getDb } from '../../db'

const router = express.Router()

function getOptionalUser(req: express.Request) {
  return {
    userId: (req.headers['x-user-id'] as string | undefined) || undefined,
    email: (req.headers['x-user-email'] as string | undefined) || undefined,
  }
}

/** POST /api/mobile-app-analytics/app */
router.post('/app', async (req, res) => {
  try {
    const payload = req.body
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ error: 'Invalid payload. Expected a JSON object.' })
    }

    const { userId, email } = getOptionalUser(req)
    const analyticsDocument: Record<string, unknown> = {
      ...payload,
      createdAtUtc: moment.utc().toDate(),
      source: 'mobile-app',
    }

    if (userId) analyticsDocument.userId = userId
    if (email) analyticsDocument.email = email

    await getDb().collection('internal-analytics').insertOne(analyticsDocument)

    return res.json({
      success: true,
      message: 'Analytics data saved successfully',
    })
  } catch (error) {
    console.error('Analytics API error:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

/** POST /api/mobile-app-analytics/errors */
router.post('/errors', async (req, res) => {
  try {
    const payload = req.body
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ error: 'Invalid payload. Expected a JSON object.' })
    }

    const { userId, email } = getOptionalUser(req)
    const userAgent = req.headers['user-agent']
    const platform = (req.headers['x-platform'] as string) || 'unknown'
    const appVersion = (req.headers['x-app-version'] as string) || 'unknown'

    const errorDocument: Record<string, unknown> = {
      errorType: payload.errorType || 'upload_error',
      errorMessage: payload.errorMessage || 'Unknown error',
      errorDetails: payload.errorDetails || {},
      errorCode: payload.errorCode,
      errorStatus: payload.errorStatus,
      stackTrace: payload.stackTrace,
      context: {
        siteId: payload.siteId,
        imageUri: payload.imageUri ? String(payload.imageUri).substring(0, 100) : null,
        fileName: payload.fileName,
        fileSize: payload.fileSize,
        ...(payload.context || {}),
      },
      device: {
        platform,
        appVersion,
        userAgent: userAgent ? String(userAgent).substring(0, 200) : null,
      },
      createdAtUtc: moment.utc().toDate(),
      source: 'mobile-app',
    }

    if (userId) errorDocument.userId = userId
    if (email) errorDocument.email = email

    await getDb().collection('error-logs').insertOne(errorDocument)

    return res.json({
      success: true,
      message: 'Error logged successfully',
    })
  } catch (error) {
    console.error('Error logging API error:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

export default router
