import { randomBytes, scrypt } from 'crypto'
import { promisify } from 'util'

const scryptAsync = promisify(scrypt)

const SCRYPT_KEYLEN = 64
const SALT_BYTES = 16

/** Format: scrypt$<salt_hex>$<hash_hex> */
export async function hashPrivatePassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES)
  const derived = (await scryptAsync(password, salt, SCRYPT_KEYLEN)) as Buffer
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`
}
