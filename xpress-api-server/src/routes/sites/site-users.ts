import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'

const router = express.Router()

const requireAuthenticatedUser = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authenticated' },
])

const bodySchema = z.object({
  users: z.array(z.record(z.string(), z.any())),
})

/** POST /api/sites/v1/users — enrich access-list users by email */
router.post('/users', requireAuthenticatedUser, async (req, res) => {
  try {
    const parsed = bodySchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid payload: 'users' must be an array" })
    }

    const { users } = parsed.data
    const emails = users.map((user: any) => user.email).filter(Boolean)

    const sanitized = await getDb()
      .collection('users')
      .find({ email: { $in: emails } })
      .project({ firstName: 1, lastName: 1, email: 1 })
      .toArray()

    const userByEmail = new Map<string, any>(sanitized.map((u: any) => [u.email, u]))

    const enriched = users.map((u: any) => {
      const match = userByEmail.get(u.email)
      const name = match
        ? `${match.firstName ?? ''} ${match.lastName ?? ''}`.trim() || u.name
        : u.name
      const email = match?.email ?? u.email ?? null
      return { ...u, name, email }
    })

    return res.json(enriched)
  } catch (error) {
    console.error('Error fetching users by emails:', error)
    return res.status(500).json({ error: 'Failed to fetch users' })
  }
})

export default router
