import { getDb } from '../../db'
import type { DeleteRequestBody } from './schemas'

export async function submitDeleteRequest(
  input: DeleteRequestBody,
): Promise<{ success: true; message: string }> {
  await getDb().collection('delete_requests').insertOne({
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    reason: input.reason.trim(),
    timestamp: new Date(),
  })

  return {
    success: true,
    message: 'Delete request submitted successfully',
  }
}
