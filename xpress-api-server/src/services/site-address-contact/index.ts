import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { AddressContactError, type AddressContact } from './schemas'

const COLLECTION = 'sites'

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null

const readString = (value: unknown): string => (typeof value === 'string' ? value : '')

function getDefaultBranchIndex(branches: unknown[]): number {
  const mainIndex = branches.findIndex((branch) => asRecord(branch)?.slug === 'main')
  return mainIndex >= 0 ? mainIndex : 0
}

function readAddressContact(branch: Record<string, unknown>): AddressContact {
  const meta = asRecord(branch.meta)
  const address = asRecord(meta?.address)
  const contact = asRecord(meta?.contact)

  return {
    address: {
      addressLine1: readString(address?.addressLine1),
      addressLine2: readString(address?.addressLine2),
      city: readString(address?.city),
      state: readString(address?.state),
      pin: readString(address?.pin),
    },
    contact: {
      email: readString(contact?.email),
      phone: readString(contact?.phone),
    },
  }
}

async function loadBranches(siteId: string): Promise<unknown[]> {
  const site = await getDb()
    .collection(COLLECTION)
    .findOne(
      { _id: new ObjectId(siteId) },
      { projection: { 'site.branches': 1 } },
    )

  if (!site) {
    throw new AddressContactError('Site not found', 404)
  }

  const branches = asRecord(site.site)?.branches
  if (!Array.isArray(branches) || branches.length === 0) {
    throw new AddressContactError('Site branch not found', 404)
  }

  return branches
}

export async function getAddressContact(siteId: string): Promise<AddressContact> {
  const branches = await loadBranches(siteId)
  const branch = asRecord(branches[getDefaultBranchIndex(branches)])!
  return readAddressContact(branch)
}

export async function putAddressContact(
  siteId: string,
  addressContact: AddressContact,
): Promise<AddressContact> {
  const branches = await loadBranches(siteId)
  const index = getDefaultBranchIndex(branches)

  await getDb()
    .collection(COLLECTION)
    .updateOne(
      { _id: new ObjectId(siteId) },
      {
        $set: {
          [`site.branches.${index}.meta.address`]: {
            addressLine1: addressContact.address.addressLine1,
            addressLine2: addressContact.address.addressLine2,
            city: addressContact.address.city,
            state: addressContact.address.state,
            pin: addressContact.address.pin,
          },
          [`site.branches.${index}.meta.contact`]: {
            email: addressContact.contact.email,
            phone: addressContact.contact.phone,
          },
        },
      },
    )

  return addressContact
}
