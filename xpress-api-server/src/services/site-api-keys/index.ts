import crypto from 'node:crypto'
import { ObjectId, type Collection } from 'mongodb'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'
import {
  API_KEY_MAX_ACTIVE_PER_SITE,
  API_KEY_MAX_LIFETIME_DAYS,
  ApiKeyError,
  type ApiKeySummary,
  type CreateApiKeyBody,
} from './schemas'

// Hashing, prefix and collection come from xpress-defense, which validates keys on requests.
const { API_KEY_COLLECTION: COLLECTION, API_KEY_PREFIX, hashApiKey } = xpressSecurity.apiKeys
const DAY_MS = 24 * 60 * 60 * 1000
/** Lets a client pick "90 days from now" without clock skew tripping the limit. */
const EXPIRY_GRACE_MS = 60 * 60 * 1000
const PREVIEW_LENGTH = API_KEY_PREFIX.length + 8

type ApiKeyDoc = {
  _id: ObjectId
  siteId: ObjectId
  description: string
  /** sha256 of the full key; the key itself is never stored. */
  keyHash: string
  keyPreview: string
  createdAt: Date
  expiresAt: Date
  lastUsedAt: Date | null
  revokedAt: Date | null
  revokedByUserId: string | null
  createdByUserId: string
  createdByEmail: string | null
}

function collection(): Collection<ApiKeyDoc> {
  return getDb().collection<ApiKeyDoc>(COLLECTION)
}

let indexesReady: Promise<unknown> | null = null
function ensureIndexes(): Promise<unknown> {
  if (!indexesReady) {
    indexesReady = collection()
      .createIndexes([
        { key: { keyHash: 1 }, unique: true },
        { key: { siteId: 1, revokedAt: 1, expiresAt: 1 } },
      ])
      .catch((error) => {
        indexesReady = null
        throw error
      })
  }
  return indexesReady
}

function generateRawKey(): string {
  return `${API_KEY_PREFIX}${crypto.randomBytes(32).toString('base64url')}`
}

function toSummary(doc: ApiKeyDoc, now: Date): ApiKeySummary {
  return {
    id: doc._id.toHexString(),
    description: doc.description,
    keyPreview: doc.keyPreview,
    status: doc.expiresAt.getTime() <= now.getTime() ? 'expired' : 'active',
    createdAt: doc.createdAt.toISOString(),
    expiresAt: doc.expiresAt.toISOString(),
    lastUsedAt: doc.lastUsedAt ? doc.lastUsedAt.toISOString() : null,
    createdBy: { userId: doc.createdByUserId, email: doc.createdByEmail },
  }
}

/** Non-revoked keys of a site, newest first; expired ones are listed so owners can see and clear them. */
export async function listApiKeys(siteId: string): Promise<ApiKeySummary[]> {
  const now = new Date()
  const docs = await collection()
    .find({ siteId: new ObjectId(siteId), revokedAt: null })
    .sort({ createdAt: -1 })
    .toArray()
  return docs.map((doc) => toSummary(doc, now))
}

export async function createApiKey(input: {
  siteId: string
  body: CreateApiKeyBody
  userId: string
  email: string | null
}): Promise<{ apiKey: ApiKeySummary; secret: string }> {
  await ensureIndexes()

  const now = new Date()
  const expiresAt = new Date(input.body.expiresAt)
  if (expiresAt.getTime() <= now.getTime()) {
    throw new ApiKeyError('Expiry date must be in the future', 400)
  }
  if (expiresAt.getTime() > now.getTime() + API_KEY_MAX_LIFETIME_DAYS * DAY_MS + EXPIRY_GRACE_MS) {
    throw new ApiKeyError(
      `Expiry date can be at most ${API_KEY_MAX_LIFETIME_DAYS} days from today`,
      400,
    )
  }

  const siteObjectId = new ObjectId(input.siteId)
  const activeCount = await collection().countDocuments({
    siteId: siteObjectId,
    revokedAt: null,
    expiresAt: { $gt: now },
  })
  if (activeCount >= API_KEY_MAX_ACTIVE_PER_SITE) {
    throw new ApiKeyError(
      `A site can have at most ${API_KEY_MAX_ACTIVE_PER_SITE} active API keys. Revoke one to create another.`,
      409,
    )
  }

  const secret = generateRawKey()
  const doc: ApiKeyDoc = {
    _id: new ObjectId(),
    siteId: siteObjectId,
    description: input.body.description,
    keyHash: hashApiKey(secret),
    keyPreview: secret.slice(0, PREVIEW_LENGTH),
    createdAt: now,
    expiresAt,
    lastUsedAt: null,
    revokedAt: null,
    revokedByUserId: null,
    createdByUserId: input.userId,
    createdByEmail: input.email,
  }
  await collection().insertOne(doc)

  return { apiKey: toSummary(doc, now), secret }
}

/** Soft-revokes a key: it stops working at once and leaves the list, but the record stays for audit. */
export async function revokeApiKey(input: {
  siteId: string
  keyId: string
  userId: string
}): Promise<void> {
  const result = await collection().updateOne(
    { _id: new ObjectId(input.keyId), siteId: new ObjectId(input.siteId), revokedAt: null },
    { $set: { revokedAt: new Date(), revokedByUserId: input.userId } },
  )
  if (result.matchedCount === 0) {
    throw new ApiKeyError('API key not found', 404)
  }
}
