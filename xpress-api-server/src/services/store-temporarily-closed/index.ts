import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { hashPrivatePassword } from './password'
import type {
  PutTemporarilyClosedBody,
  TemporarilyClosedDoc,
  TemporarilyClosedStatus,
} from './schemas'

export class TemporarilyClosedError extends Error {
  status: number

  constructor(message: string, status = 400) {
    super(message)
    this.name = 'TemporarilyClosedError'
    this.status = status
  }
}

function readDoc(raw: unknown): TemporarilyClosedDoc {
  if (!raw || typeof raw !== 'object') {
    return {
      enabled: false,
      message: '',
      passwordHash: '',
      passwordUpdatedAt: null,
    }
  }
  const closed = raw as Record<string, unknown>
  return {
    enabled: closed.enabled === true,
    message: typeof closed.message === 'string' ? closed.message : '',
    passwordHash: typeof closed.passwordHash === 'string' ? closed.passwordHash : '',
    passwordUpdatedAt: closed.passwordUpdatedAt
      ? new Date(closed.passwordUpdatedAt as string | Date)
      : null,
  }
}

function toStatus(doc: TemporarilyClosedDoc): TemporarilyClosedStatus {
  return {
    temporarilyClosed: doc.enabled,
    temporarilyClosedMessage: doc.message,
    passwordSet: Boolean(doc.passwordHash),
  }
}

export async function getTemporarilyClosedStatus(
  siteId: string,
): Promise<TemporarilyClosedStatus> {
  const site = await getDb()
    .collection('sites')
    .findOne(
      { _id: new ObjectId(siteId) },
      { projection: { temporarilyClosed: 1 } },
    )

  if (!site) {
    throw new TemporarilyClosedError('Site not found', 404)
  }

  return toStatus(readDoc(site.temporarilyClosed))
}

export async function putTemporarilyClosedStatus(
  input: PutTemporarilyClosedBody,
): Promise<TemporarilyClosedStatus> {
  const site = await getDb()
    .collection('sites')
    .findOne(
      { _id: new ObjectId(input.siteId) },
      { projection: { temporarilyClosed: 1 } },
    )

  if (!site) {
    throw new TemporarilyClosedError('Site not found', 404)
  }

  const current = readDoc(site.temporarilyClosed)
  const nextPassword = input.privatePassword?.trim()

  if (input.temporarilyClosed === true && !current.passwordHash && !nextPassword) {
    throw new TemporarilyClosedError(
      'A private password is required before enabling maintenance',
      400,
    )
  }

  const nextDoc: TemporarilyClosedDoc = {
    enabled: input.temporarilyClosed,
    message: input.temporarilyClosedMessage ?? current.message,
    passwordHash: current.passwordHash,
    passwordUpdatedAt: current.passwordUpdatedAt,
  }

  if (nextPassword) {
    nextDoc.passwordHash = await hashPrivatePassword(nextPassword)
    nextDoc.passwordUpdatedAt = new Date()
  }

  await getDb()
    .collection('sites')
    .updateOne(
      { _id: new ObjectId(input.siteId) },
      { $set: { temporarilyClosed: nextDoc } },
    )

  return toStatus(nextDoc)
}
