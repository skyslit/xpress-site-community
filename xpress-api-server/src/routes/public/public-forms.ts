import express from 'express'
import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { toFormDto } from '../../lib/form-dto'

const router = express.Router()

function clientIpFrom(
  req: express.Request,
  submissionData: { clientIp?: string },
) {
  return (
    submissionData.clientIp ||
    req.headers['x-forwarded-for'] ||
    req.headers['x-real-ip'] ||
    'unknown'
  )
}

/** GET /api/public/v1/forms/:id — public form fill (no auth). */
router.get('/forms/:id', async (req, res) => {
  try {
    const id = req.params.id
    const form = await getDb().collection('forms').findOne({
      _id: new ObjectId(id),
    })

    if (!form) {
      return res.status(404).json({ error: 'Form not found' })
    }

    return res.json(toFormDto(form))
  } catch (error) {
    console.error('Error fetching public form:', error)
    return res.status(500).json({ error: 'Failed to fetch form' })
  }
})

/** POST /api/public/v1/form-submissions — public submit with reCAPTCHA. */
router.post('/form-submissions', async (req, res) => {
  try {
    const submissionData = req.body
    const db = getDb()

    if (!submissionData.formId) {
      return res.status(400).json({ error: 'Form ID is required' })
    }

    let form
    try {
      form = await db.collection('forms').findOne({
        _id: new ObjectId(submissionData.formId),
      })
      if (!form) {
        return res.status(404).json({ error: 'Form not found' })
      }
    } catch {
      return res.status(400).json({ error: 'Invalid form ID' })
    }

    if (!submissionData.recaptchaToken) {
      return res.status(400).json({ error: 'reCAPTCHA token is required' })
    }

    const recaptchaSecret = process.env.RECAPTCHA_SECRET_KEY
    if (!recaptchaSecret) {
      console.error('RECAPTCHA_SECRET_KEY not configured')
      return res.status(500).json({ error: 'reCAPTCHA configuration error' })
    }

    let recaptchaScore = null
    try {
      const recaptchaResponse = await fetch(
        'https://www.google.com/recaptcha/api/siteverify',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            secret: recaptchaSecret,
            response: submissionData.recaptchaToken,
            remoteip: String(clientIpFrom(req, submissionData)),
          }),
        },
      )

      const recaptchaResult = (await recaptchaResponse.json()) as {
        success?: boolean
        score?: number
      }

      if (!recaptchaResult.success || recaptchaResult.score < 0.5) {
        return res.status(400).json({ error: 'reCAPTCHA verification failed' })
      }

      recaptchaScore = recaptchaResult.score
    } catch (recaptchaError) {
      console.error('reCAPTCHA verification error:', recaptchaError)
      return res.status(400).json({ error: 'reCAPTCHA verification failed' })
    }

    const document = {
      formId: submissionData.formId,
      siteId: form.siteId,
      formName: form.title,
      formData: submissionData.formData,
      submittedAt: new Date(),
      userAgent: req.headers['user-agent'] || '',
      ipAddress: clientIpFrom(req, submissionData),
      recaptchaScore,
    }

    const result = await db.collection('form_submissions').insertOne(document)

    return res.status(201).json({
      id: result.insertedId.toString(),
      message: 'Form submission saved successfully',
    })
  } catch (error) {
    console.error('Error saving form submission:', error)
    return res.status(500).json({ error: 'Failed to save form submission' })
  }
})

export default router
