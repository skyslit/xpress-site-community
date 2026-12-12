import express from 'express'
import { getDb } from '../../db'

const router = express.Router()

/** GET /api/configs/countdown */
router.get('/countdown', async (_req, res) => {
  try {
    const config = await getDb().collection('app-configs').findOne({})

    if (!config || !(config as any).offerEndDate) {
      return res.json({
        success: true,
        data: {
          offerEndDate: null,
        },
      })
    }

    return res.json({
      success: true,
      data: {
        offerEndDate: (config as any).offerEndDate,
      },
    })
  } catch (error) {
    console.error('Get countdown date error:', error)
    return res.status(500).json({ success: false, error: 'Internal server error' })
  }
})

export default router
