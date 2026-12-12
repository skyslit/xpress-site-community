import { ObjectId } from 'mongodb'
import { getDb } from '../../db'

const LEGAL_DOCUMENTS = 'legal_documents'
const USER_LEGAL_AGREEMENTS = 'user_legal_agreements'
const DOCUMENT_TYPE = 'terms_and_conditions' as const

export type AgreementDeviceType = 'web' | 'app'

export type PublishedTermsDocument = {
  documentId: string
  title: string
  content: string
}

type LegalDocumentDoc = {
  _id: ObjectId
  type: string
  version: number
  title: string
  content: string
  contentHash: string
  status: string
}

type UserLegalAgreementDoc = {
  _id?: ObjectId
  userId: string
  documentType: typeof DOCUMENT_TYPE
  documentId: string
  version: number
  contentHash: string
  deviceType: AgreementDeviceType
  agreedAt: Date
  ip?: string
  userAgent?: string
}

function serializePublished(doc: LegalDocumentDoc): PublishedTermsDocument {
  return {
    documentId: doc._id.toString(),
    title: doc.title,
    content: doc.content,
  }
}

export async function getTermsAcceptanceStatus(userId: string): Promise<{
  needsAcceptance: boolean
  document: PublishedTermsDocument | null
}> {
  const db = getDb()

  const publishedMeta = await db.collection<LegalDocumentDoc>(LEGAL_DOCUMENTS).findOne(
    { type: DOCUMENT_TYPE, status: 'published' },
    { projection: { version: 1 } }
  )

  // No published terms yet (bootstrap): do not block the app.
  if (!publishedMeta) {
    return { needsAcceptance: false, document: null }
  }

  const agreement = await db.collection<UserLegalAgreementDoc>(USER_LEGAL_AGREEMENTS).findOne({
    userId,
    documentType: DOCUMENT_TYPE,
    version: publishedMeta.version,
  })

  if (agreement) {
    return { needsAcceptance: false, document: null }
  }

  const published = await db.collection<LegalDocumentDoc>(LEGAL_DOCUMENTS).findOne({
    _id: publishedMeta._id,
    status: 'published',
  })

  if (!published) {
    return { needsAcceptance: false, document: null }
  }

  return {
    needsAcceptance: true,
    document: serializePublished(published),
  }
}

export class TermsAcceptError extends Error {
  status: number

  constructor(message: string, status = 400) {
    super(message)
    this.name = 'TermsAcceptError'
    this.status = status
  }
}

export async function acceptPublishedTerms(params: {
  userId: string
  documentId: string
  deviceType: AgreementDeviceType
  ip?: string
  userAgent?: string
}): Promise<{ accepted: true }> {
  const { userId, documentId, deviceType, ip, userAgent } = params

  if (!ObjectId.isValid(documentId)) {
    throw new TermsAcceptError('Invalid document id')
  }

  const db = getDb()

  const published = await db.collection<LegalDocumentDoc>(LEGAL_DOCUMENTS).findOne({
    type: DOCUMENT_TYPE,
    status: 'published',
  })

  if (!published) {
    throw new TermsAcceptError('No published terms available', 404)
  }

  if (published._id.toString() !== documentId) {
    throw new TermsAcceptError(
      'This terms version is no longer current. Refresh and try again.'
    )
  }

  const agreement: UserLegalAgreementDoc = {
    userId,
    documentType: DOCUMENT_TYPE,
    documentId: published._id.toString(),
    version: published.version,
    contentHash: published.contentHash,
    deviceType,
    agreedAt: new Date(),
    ...(ip ? { ip } : {}),
    ...(userAgent ? { userAgent } : {}),
  }

  try {
    await db.collection<UserLegalAgreementDoc>(USER_LEGAL_AGREEMENTS).insertOne(agreement)
  } catch (error: any) {
    if (error?.code === 11000) {
      return { accepted: true }
    }
    throw error
  }

  return { accepted: true }
}
