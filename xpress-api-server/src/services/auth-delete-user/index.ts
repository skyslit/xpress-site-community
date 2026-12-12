import { ObjectId } from 'mongodb'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'

function serviceError(message: string, status = 400): Error {
  return Object.assign(new Error(message), { status })
}

/**
 * Hard-deletes a user and related collections.
 * Mirrors xpress-web-app DELETE /api/auth/delete-user.
 */
export async function deleteUser(userId: string): Promise<{ message: string }> {
  if (!ObjectId.isValid(userId) || String(userId).length !== 24) {
    throw serviceError('A valid userId is required')
  }

  const db = getDb()
  const userObjectId = new ObjectId(userId)
  const user = await db.collection('users').findOne({ _id: userObjectId })

  if (!user) {
    throw serviceError('User not found', 404)
  }

  if (user.markedForDeletion !== true) {
    throw serviceError('User is not marked for deletion')
  }

  const siteMaps = await xpressSecurity.acl.getSiteAccesses(userId)
  if (siteMaps.length > 0) {
    throw serviceError('Delete site to delete user')
  }

  const site = await db.collection('sites').findOne(
    { createdBy: userId },
    { projection: { _id: 1 } },
  )
  if (site) {
    throw serviceError('User has sites')
  }

  await Promise.all([
    db.collection('device_tokens').deleteMany({ userId }),
    db.collection('internal-analytics').deleteMany({ createdBy: userId }),
    db.collection('notification_last_user_checked').deleteMany({ userId }),
    db.collection('site_user_roles').deleteMany({ userId }),
    db.collection('user_secure_sessions').deleteMany({ userId }),
  ])

  await db.collection('users').deleteOne({ _id: userObjectId })
  await db.collection('deleted_users').insertOne({
    userId,
    email: user.email ?? null,
    deletedAt: new Date(),
  })

  return { message: 'User deleted successfully' }
}
