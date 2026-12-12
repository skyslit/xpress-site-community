import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

/**
 * Password and security-answer hashing with Node's built-in scrypt.
 *
 * Parameters follow OWASP's scrypt guidance (N=2^15, r=8, p=3: ~32 MB per hash,
 * equivalent work to N=2^17, p=1 at a quarter of the memory). They are stored
 * with each hash, so they can be raised later without invalidating old hashes.
 *
 * Format: scrypt$<N>$<r>$<p>$<salt base64>$<hash base64>
 */
const N = 2 ** 15;
const R = 8;
const P = 3;
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;

function derive(secret: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
    const options: ScryptOptions = { N: n, r, p, maxmem: 128 * n * r * 2 };
    return new Promise((resolve, reject) => {
        scrypt(secret.normalize('NFKC'), salt, KEY_LENGTH, options, (error, key) => {
            if (error) reject(error);
            else resolve(key);
        });
    });
}

export async function hashSecret(secret: string): Promise<string> {
    const salt = randomBytes(SALT_LENGTH);
    const key = await derive(secret, salt, N, R, P);
    return ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifySecret(secret: string, stored: string): Promise<boolean> {
    const parts = String(stored || '').split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

    const [n, r, p] = parts.slice(1, 4).map(Number);
    if (![n, r, p].every((value) => Number.isInteger(value) && value > 0) || n > 2 ** 20) return false;

    const salt = Buffer.from(parts[4], 'base64');
    const expected = Buffer.from(parts[5], 'base64');
    const actual = await derive(secret, salt, n, r, p);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
}

let dummyHash: Promise<string> | null = null;

/**
 * Burns the same time as a real check, so "no such account" and "wrong
 * password" are indistinguishable by response time.
 */
export async function verifyAgainstDummy(secret: string): Promise<false> {
    dummyHash ??= hashSecret(randomBytes(16).toString('hex'));
    await verifySecret(secret, await dummyHash);
    return false;
}

/** Security answers compare case- and spacing-insensitively. */
export function normalizeAnswer(answer: string): string {
    return answer.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}
