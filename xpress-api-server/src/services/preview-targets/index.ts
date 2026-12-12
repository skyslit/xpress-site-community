import { randomBytes } from 'node:crypto'
import { getDb } from '../../db'
import getBaseDomain from '../../lib/get-base-domain'

const COLLECTION = 'preview_targets'
const KEY_LENGTH = 6
const KEY_CHARSET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
const TTL_SECONDS = 30 * 60
const MAX_INSERT_ATTEMPTS = 5
const MAX_OPEN_URL_LENGTH = 2048

export type PreviewTarget = {
  key: string
  expiresAt: string
  url: string
  openUrl: string | null
}

type PreviewTargetDoc = {
  key: string
  createdAt: Date
  openUrl?: string | null
  claimedAt?: Date
  claimedByUserId?: string
}

export class PreviewTargetNotFoundError extends Error {
  constructor() {
    super('Preview target not found')
    this.name = 'PreviewTargetNotFoundError'
  }
}

export class PreviewTargetAlreadyClaimedError extends Error {
  constructor() {
    super('Preview target already claimed')
    this.name = 'PreviewTargetAlreadyClaimedError'
  }
}

export class InvalidPreviewTargetOpenUrlError extends Error {
  constructor() {
    super('A valid https preview URL with otp and token is required')
    this.name = 'InvalidPreviewTargetOpenUrlError'
  }
}

function generateKey() {
  const bytes = randomBytes(KEY_LENGTH)
  let key = ''
  for (let i = 0; i < KEY_LENGTH; i++) {
    key += KEY_CHARSET[bytes[i] % KEY_CHARSET.length]
  }
  return key
}

function isDuplicateKeyError(error: unknown) {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === 11000
  )
}

function previewTargetUrl(key: string) {
  const baseDomain = getBaseDomain() || 'xpress.site'
  return `https://app.${baseDomain}/preview-target/${key}`
}

export function normalizePreviewTargetKey(value: unknown): string {
  if (typeof value !== 'string') {
    return ''
  }
  return value.trim().toUpperCase()
}

export function isPreviewTargetKey(key: string): boolean {
  if (key.length !== KEY_LENGTH) {
    return false
  }
  for (const character of key) {
    if (!KEY_CHARSET.includes(character)) {
      return false
    }
  }
  return true
}

export function isValidPreviewOpenUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim() || value.length > MAX_OPEN_URL_LENGTH) {
    return false
  }

  try {
    const parsed = new URL(value.trim())
    if (parsed.protocol !== 'https:') {
      return false
    }
    return Boolean(parsed.searchParams.get('otp') && parsed.searchParams.get('token'))
  } catch {
    return false
  }
}

function toPublicPreviewTarget(doc: PreviewTargetDoc): PreviewTarget {
  return {
    key: doc.key,
    expiresAt: new Date(doc.createdAt.getTime() + TTL_SECONDS * 1000).toISOString(),
    url: previewTargetUrl(doc.key),
    openUrl: typeof doc.openUrl === 'string' && doc.openUrl ? doc.openUrl : null,
  }
}

export async function createPreviewTarget(): Promise<PreviewTarget> {
  const collection = getDb().collection<PreviewTargetDoc>(COLLECTION)
  let key = ''
  let createdAt = new Date()

  for (let attempt = 0; attempt < MAX_INSERT_ATTEMPTS; attempt++) {
    key = generateKey()
    createdAt = new Date()

    try {
      await collection.insertOne({ key, createdAt })
      break
    } catch (error) {
      if (isDuplicateKeyError(error) && attempt < MAX_INSERT_ATTEMPTS - 1) {
        continue
      }
      throw error
    }
  }

  return toPublicPreviewTarget({ key, createdAt })
}

export async function getPreviewTarget(rawKey: unknown): Promise<PreviewTarget> {
  const key = normalizePreviewTargetKey(rawKey)
  if (!isPreviewTargetKey(key)) {
    throw new PreviewTargetNotFoundError()
  }

  const doc = await getDb().collection<PreviewTargetDoc>(COLLECTION).findOne({ key })
  if (!doc) {
    throw new PreviewTargetNotFoundError()
  }

  return toPublicPreviewTarget(doc)
}

export async function claimPreviewTarget(params: {
  key: unknown
  openUrl: unknown
  userId: string
}): Promise<PreviewTarget> {
  const key = normalizePreviewTargetKey(params.key)
  if (!isPreviewTargetKey(key)) {
    throw new PreviewTargetNotFoundError()
  }

  if (!isValidPreviewOpenUrl(params.openUrl)) {
    throw new InvalidPreviewTargetOpenUrlError()
  }

  const collection = getDb().collection<PreviewTargetDoc>(COLLECTION)
  const existing = await collection.findOne({ key })
  if (!existing) {
    throw new PreviewTargetNotFoundError()
  }
  if (existing.openUrl) {
    throw new PreviewTargetAlreadyClaimedError()
  }

  const updated = await collection.findOneAndUpdate(
    {
      key,
      $or: [{ openUrl: { $exists: false } }, { openUrl: null }, { openUrl: '' }],
    },
    {
      $set: {
        openUrl: params.openUrl.trim(),
        claimedAt: new Date(),
        claimedByUserId: params.userId,
      },
    },
    { returnDocument: 'after' },
  )

  if (!updated) {
    throw new PreviewTargetAlreadyClaimedError()
  }

  return toPublicPreviewTarget(updated)
}
