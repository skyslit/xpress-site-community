import { getDb } from '../../db'
import type { PolicyDocument, PolicyDocumentType, PutPolicyDocumentInput } from './schemas'
import { getPolicyTemplate } from './templates'

const COLLECTION = 'store-settings'

export async function getPolicyDocument(
  siteId: string,
  documentType: PolicyDocumentType,
): Promise<PolicyDocument> {
  const storeSettings = await getDb()
    .collection(COLLECTION)
    .findOne({ siteId }, { projection: { policyDocuments: 1, _id: 0 } })

  const documentData = storeSettings?.policyDocuments?.[documentType] as
    | { content?: unknown; isEnabled?: unknown }
    | undefined

  // Never persisted: seed editor with template, keep off storefront until save.
  // Do not treat saved empty/whitespace as "never saved" (would wipe isEnabled).
  if (documentData == null) {
    return {
      content: getPolicyTemplate(documentType),
      isEnabled: false,
    }
  }

  const content =
    typeof documentData.content === 'string' && documentData.content.trim().length > 0
      ? documentData.content
      : getPolicyTemplate(documentType)

  return {
    content,
    isEnabled: typeof documentData.isEnabled === 'boolean' ? documentData.isEnabled : true,
  }
}

export async function putPolicyDocument(
  siteId: string,
  documentType: PolicyDocumentType,
  input: PutPolicyDocumentInput,
): Promise<PolicyDocument> {
  await getDb().collection(COLLECTION).updateOne(
    { siteId },
    {
      $set: {
        siteId,
        [`policyDocuments.${documentType}`]: {
          content: input.content,
          isEnabled: input.isEnabled,
          updatedAt: new Date(),
        },
        updatedAt: new Date(),
      },
    },
    { upsert: true },
  )

  return {
    content: input.content,
    isEnabled: input.isEnabled,
  }
}
