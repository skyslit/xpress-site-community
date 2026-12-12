import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { getCountryByCode, getDefaultTaxRate } from '../site-creation/countries'
import {
  defaultTaxSettingsForCountry,
  validateTaxSettingsForCountry,
  type TaxSettings,
} from './schemas'

export class TaxSettingsValidationError extends Error {
  readonly issues: Array<{ path: string; message: string }>

  constructor(issues: Array<{ path: string; message: string }>) {
    super(issues[0]?.message ?? 'Invalid tax settings')
    this.name = 'TaxSettingsValidationError'
    this.issues = issues
  }
}

const STORE_SETTINGS_COLLECTION = 'store-settings'
const SITES_COLLECTION = 'sites'

function normalizeTaxSettings(raw: unknown, fallbackRate: number): TaxSettings {
  if (!raw || typeof raw !== 'object') {
    return defaultTaxSettingsForCountry(fallbackRate)
  }

  const settings = raw as Record<string, unknown>
  const storedRate = settings.defaultGstRate

  return {
    gstEnabled: Boolean(settings.gstEnabled),
    gstNumber: typeof settings.gstNumber === 'string' ? settings.gstNumber : '',
    selectedState: typeof settings.selectedState === 'string' ? settings.selectedState : '',
    defaultGstRate: typeof storedRate === 'number' ? storedRate : fallbackRate,
    defaultHsnSac: typeof settings.defaultHsnSac === 'string' ? settings.defaultHsnSac : '',
    taxInclusive: Boolean(settings.taxInclusive),
  }
}

function prepareTaxSettingsForPersist(
  settings: TaxSettings,
  countryDefaultRate: number,
): TaxSettings {
  const gstNumber = settings.gstNumber.trim().toUpperCase()

  if (!settings.gstEnabled) {
    return {
      gstEnabled: false,
      gstNumber,
      selectedState: '',
      defaultGstRate: countryDefaultRate,
      defaultHsnSac: '',
      taxInclusive: settings.taxInclusive,
    }
  }

  return {
    ...settings,
    gstNumber,
  }
}

async function getSiteCountryCode(siteId: string): Promise<string> {
  const site = await getDb()
    .collection(SITES_COLLECTION)
    .findOne(
      { _id: new ObjectId(siteId) },
      { projection: { 'meta.countryCode': 1 } },
    )
  return getCountryByCode(site?.meta?.countryCode).countryCode
}

export async function getTaxSettings(siteId: string): Promise<TaxSettings> {
  const countryCode = await getSiteCountryCode(siteId)
  const fallbackRate = getDefaultTaxRate(countryCode)
  const storeSettings = await getDb()
    .collection(STORE_SETTINGS_COLLECTION)
    .findOne({ siteId }, { projection: { taxSettings: 1, _id: 0 } })

  return normalizeTaxSettings(storeSettings?.taxSettings, fallbackRate)
}

export async function putTaxSettings(
  siteId: string,
  taxSettings: TaxSettings,
): Promise<{ taxSettings: TaxSettings; modifiedCount: number }> {
  const countryCode = await getSiteCountryCode(siteId)
  const countryDefaultRate = getDefaultTaxRate(countryCode)
  const countryIssues = validateTaxSettingsForCountry(taxSettings, countryCode)
  if (countryIssues.length > 0) {
    throw new TaxSettingsValidationError(countryIssues)
  }

  const normalizedSettings = prepareTaxSettingsForPersist(taxSettings, countryDefaultRate)
  const db = getDb()

  const result = await db.collection(STORE_SETTINGS_COLLECTION).updateOne(
    { siteId },
    {
      $set: {
        siteId,
        taxSettings: normalizedSettings,
        updatedAt: new Date(),
      },
    },
    { upsert: true },
  )

  // Keep site Basic Info / footer GST in sync (same as Expo tax settings save).
  await db.collection(SITES_COLLECTION).updateOne(
    { _id: new ObjectId(siteId) },
    {
      $set: {
        'meta.gstin': normalizedSettings.gstEnabled ? normalizedSettings.gstNumber : '',
      },
    },
  )

  return {
    taxSettings: normalizedSettings,
    modifiedCount: result.modifiedCount,
  }
}
