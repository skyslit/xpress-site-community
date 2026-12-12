import { getDb } from '../../db'
import { CUSTOM_SCRIPTS_COLLECTION, MAX_SCRIPT_LENGTH } from '../site-integrations/schemas'

function serviceError(message: string, status = 400): Error {
  return Object.assign(new Error(message), { status })
}

export async function getCustomScripts(siteId: string) {
  const doc = await getDb().collection(CUSTOM_SCRIPTS_COLLECTION).findOne({ siteId })
  return {
    headScript: (doc?.headScript as string) ?? '',
    bodyScript: (doc?.bodyScript as string) ?? '',
  }
}

export async function putCustomScripts(
  siteId: string,
  body: { headScript?: string; bodyScript?: string },
) {
  const col = getDb().collection(CUSTOM_SCRIPTS_COLLECTION)
  const existing = await col.findOne({ siteId })

  const headScript =
    body.headScript !== undefined ? String(body.headScript) : ((existing?.headScript as string) ?? '')
  const bodyScript =
    body.bodyScript !== undefined ? String(body.bodyScript) : ((existing?.bodyScript as string) ?? '')

  if (headScript.length > MAX_SCRIPT_LENGTH || bodyScript.length > MAX_SCRIPT_LENGTH) {
    throw serviceError(`Each script must be at most ${MAX_SCRIPT_LENGTH} characters`)
  }

  const now = new Date()
  await col.updateOne(
    { siteId },
    {
      $set: { siteId, headScript, bodyScript, updatedAt: now },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  )

  return { headScript, bodyScript, updatedAt: now }
}
