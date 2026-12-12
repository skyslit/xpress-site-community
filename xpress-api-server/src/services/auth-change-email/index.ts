import path from 'path'
import { createHmac, timingSafeEqual } from 'crypto'
import ms from 'ms'
import { ObjectId } from 'mongodb'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'
import type {
  ChangeEmailPurpose,
  GenerateChangeEmailOtpInput,
  VerifyChangeEmailOtpInput,
} from './schemas'

const CURRENT_EMAIL_PROOF_TYPE = 'change_email_current_proof'
const CURRENT_EMAIL_PROOF_TTL_SEC = 15 * 60

function serviceError(message: string, status = 400): Error {
  return Object.assign(new Error(message), { status })
}

function normalizeEmail(email: string): string {
  return xpressSecurity.utils.normalizeEmail(email).email
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET
  if (!secret) {
    throw serviceError('Server misconfigured', 500)
  }
  return secret
}

function issueCurrentEmailProof(userId: string, email: string): string {
  const exp = Math.floor(Date.now() / 1000) + CURRENT_EMAIL_PROOF_TTL_SEC
  const payload = Buffer.from(
    JSON.stringify({ typ: CURRENT_EMAIL_PROOF_TYPE, userId, email, exp }),
  ).toString('base64url')
  const sig = createHmac('sha256', getJwtSecret()).update(payload).digest('base64url')
  return `${payload}.${sig}`
}

function assertCurrentEmailProof(
  proof: string | undefined,
  userId: string,
  currentEmail: string,
): void {
  if (!proof) {
    throw serviceError('Verify your current email before choosing a new one')
  }

  const [payloadPart, sigPart] = proof.split('.')
  if (!payloadPart || !sigPart) {
    throw serviceError('Invalid current-email proof')
  }

  const expectedSig = createHmac('sha256', getJwtSecret()).update(payloadPart).digest('base64url')
  const sigBuf = Buffer.from(sigPart)
  const expectedBuf = Buffer.from(expectedSig)
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    throw serviceError('Invalid current-email proof')
  }

  let parsed: { typ?: string; userId?: string; email?: string; exp?: number }
  try {
    parsed = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'))
  } catch {
    throw serviceError('Invalid current-email proof')
  }

  if (
    parsed.typ !== CURRENT_EMAIL_PROOF_TYPE ||
    parsed.userId !== userId ||
    typeof parsed.email !== 'string' ||
    typeof parsed.exp !== 'number'
  ) {
    throw serviceError('Invalid current-email proof')
  }

  if (parsed.exp < Math.floor(Date.now() / 1000)) {
    throw serviceError('Current-email verification expired. Please start again.')
  }

  if (normalizeEmail(parsed.email) !== currentEmail) {
    throw serviceError('Current-email proof does not match this account')
  }
}

export async function generateChangeEmailOtp(
  userId: string,
  jwtEmail: string,
  input: GenerateChangeEmailOtpInput,
): Promise<{ message: string; email: string; emailSent: boolean; hashedOTP: string }> {
  const purpose = input.purpose
  const normalizedEmailResult = xpressSecurity.utils.normalizeEmail(input.email)
  const email = normalizedEmailResult.email
  const normalizedAuthEmail = normalizeEmail(jwtEmail)

  assertPurposeEmails(purpose, email, normalizedAuthEmail)

  if (purpose === 'new') {
    assertCurrentEmailProof(input.currentEmailProof, userId, normalizedAuthEmail)
  }

  const existingUser = await getDb().collection('users').findOne({ email })

  if (purpose === 'current' && !existingUser) {
    throw serviceError('No user found with this email')
  }

  if (purpose === 'new' && existingUser) {
    throw serviceError('A user with this email already exists')
  }

  const result = await xpressSecurity.identity.initiateIdentityVerification(
    email,
    '15m',
    input.previousToken,
  )

  let expiry = 'few minutes'
  try {
    // @ts-expect-error ms typings for string durations
    expiry = ms(ms(result.expiryIn), { long: true })
  } catch (error) {
    console.error(error)
  }

  if (
    normalizedEmailResult.privilegeRequested === false &&
    xpressSecurity.identity.TEST_USER_IDS.includes(email) === false
  ) {
    const emailResult = await xpressSecurity.communication.sendEmail({
      to: [email],
      subject: `Your OTP for Xpress Site - ${result.otp}`,
      body: {
        html: await xpressSecurity.communication.renderTemplateFile(
          path.join(process.cwd(), 'templates', 'email-templates', 'otp-template.html'),
          { otp: result.otp, expiry },
        ),
        text: await xpressSecurity.communication.renderTemplateFile(
          path.join(process.cwd(), 'templates', 'email-templates', 'otp-template.txt'),
          { otp: result.otp, expiry },
        ),
      },
    })

    if (emailResult.success === false) {
      throw serviceError(
        emailResult.blockedToAddresses.map((address) => address.reason).join(', '),
      )
    }
  }

  return {
    message: 'OTP generated successfully',
    email,
    emailSent: true,
    hashedOTP: result.token,
  }
}

export async function verifyChangeEmailOtp(
  userId: string,
  jwtEmail: string,
  input: VerifyChangeEmailOtpInput,
): Promise<{
  success: true
  purpose: ChangeEmailPurpose
  email: string
  currentEmailProof?: string
}> {
  const purpose = input.purpose
  const normalizedEmailResult = xpressSecurity.utils.normalizeEmail(input.email)
  const email = normalizedEmailResult.email
  const normalizedAuthEmail = normalizeEmail(jwtEmail)

  assertPurposeEmails(purpose, email, normalizedAuthEmail)

  if (purpose === 'new') {
    assertCurrentEmailProof(input.currentEmailProof, userId, normalizedAuthEmail)
  }

  const result = await xpressSecurity.identity.verifyIdentity(
    normalizedEmailResult,
    input.otp,
    input.token,
  )

  if (result.success === false) {
    throw serviceError(result.message || 'Invalid OTP')
  }

  if (purpose === 'current') {
    return {
      success: true,
      purpose,
      email,
      currentEmailProof: issueCurrentEmailProof(userId, normalizedAuthEmail),
    }
  }

  await applyEmailChange(userId, normalizedAuthEmail, email)

  return {
    success: true,
    purpose,
    email,
  }
}

function assertPurposeEmails(
  purpose: ChangeEmailPurpose,
  email: string,
  normalizedAuthEmail: string,
) {
  if (purpose === 'current' && email !== normalizedAuthEmail) {
    throw serviceError('Email must match your current account email')
  }

  if (purpose === 'new' && email === normalizedAuthEmail) {
    throw serviceError('New email must be different from your current email')
  }
}

async function applyEmailChange(userId: string, oldEmail: string, newEmail: string) {
  const db = getDb()

  if (!ObjectId.isValid(userId) || String(userId).length !== 24) {
    throw serviceError('Invalid user', 401)
  }

  const existingUser = await db.collection('users').findOne({ email: newEmail })
  if (existingUser && String(existingUser._id) !== userId) {
    throw serviceError('A user with this email already exists')
  }

  const userUpdate = await db.collection('users').updateOne(
    { _id: ObjectId.createFromHexString(userId) },
    { $set: { email: newEmail, updatedAt: new Date() } },
  )

  if (userUpdate.matchedCount === 0) {
    throw serviceError('User not found', 404)
  }

  await db.collection('sites').updateMany(
    { 'access.email': oldEmail },
    { $set: { 'access.$[elem].email': newEmail } },
    { arrayFilters: [{ 'elem.email': oldEmail }] },
  )

  try {
    const templateVars = { oldEmail, newEmail }
    const html = await xpressSecurity.communication.renderTemplateFile(
      path.join(process.cwd(), 'templates', 'email-templates', 'email-changed.html'),
      templateVars,
    )
    const text = await xpressSecurity.communication.renderTemplateFile(
      path.join(process.cwd(), 'templates', 'email-templates', 'email-changed.txt'),
      templateVars,
    )

    await Promise.all([
      xpressSecurity.communication.sendEmail({
        to: [oldEmail],
        subject: 'Your Xpress email changed',
        body: { html, text },
      }),
      xpressSecurity.communication.sendEmail({
        to: [newEmail],
        subject: 'Your Xpress email changed',
        body: { html, text },
      }),
    ])
  } catch (emailError) {
    console.error('Failed to send email-changed notification:', emailError)
  }
}
