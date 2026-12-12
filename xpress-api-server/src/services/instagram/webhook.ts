import { xpressQueue } from '@skyslit/xpress-defense'
import { createHmac, timingSafeEqual } from 'crypto'

export function verifyInstagramWebhook(opts: {
  challenge: string | null
  mode: string | null
  verifyToken: string | null
}): { ok: true; challenge: string } | { ok: false; status: number; error: string } {
  const { challenge, mode, verifyToken } = opts
  const expected = process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN?.trim() || ''
  if (!challenge || !mode || !verifyToken || !expected) {
    return { ok: false, status: 400, error: 'Challenge, mode, and verify token are required' }
  }
  if (mode !== 'subscribe' || verifyToken !== expected) {
    return { ok: false, status: 400, error: 'Invalid mode or verify token' }
  }
  return { ok: true, challenge }
}

/** Meta `X-Hub-Signature-256: sha256=<hex>` over the raw body with the Instagram app secret. */
export function isValidInstagramWebhookSignature(
  rawBody: Buffer | undefined,
  signatureHeader: string | undefined,
): boolean {
  const secret = process.env.INSTAGRAM_CLIENT_SECRET?.trim()
  const header = signatureHeader?.trim()
  if (!secret || !rawBody?.length || !header?.startsWith('sha256=')) return false

  const expected = createHmac('sha256', secret).update(rawBody).digest('hex')
  const actual = header.slice('sha256='.length).toLowerCase()
  const left = Buffer.from(expected)
  const right = Buffer.from(actual)
  return left.length === right.length && timingSafeEqual(left, right)
}

export async function enqueueInstagramWebhook(body: unknown) {
  const job = await xpressQueue.createJob(
    'default',
    'instagram-enquiries',
    JSON.stringify({ webhookBody: body }),
    3,
  )
  await xpressQueue.pushToQueue('instagram-enquiries', job)
  return { message: 'Webhook received' as const }
}
