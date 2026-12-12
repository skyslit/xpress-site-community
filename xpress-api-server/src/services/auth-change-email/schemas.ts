import { z } from 'zod'

export const changeEmailPurposeSchema = z.enum(['current', 'new'])

export const generateChangeEmailOtpSchema = z
  .object({
    email: z.email(),
    purpose: changeEmailPurposeSchema,
    /** OTP challenge token from a prior generate (resend / chain revoke). */
    previousToken: z.string().optional(),
    /** Proof that current email OTP was verified; required for purpose=new. */
    currentEmailProof: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.purpose === 'new' && !data.currentEmailProof) {
      ctx.addIssue({
        code: 'custom',
        message: 'Verify your current email before choosing a new one',
        path: ['currentEmailProof'],
      })
    }
  })

export const verifyChangeEmailOtpSchema = z
  .object({
    email: z.string().email(),
    otp: z.string().min(6).max(6),
    token: z.string(),
    purpose: changeEmailPurposeSchema,
    currentEmailProof: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.purpose === 'new' && !data.currentEmailProof) {
      ctx.addIssue({
        code: 'custom',
        message: 'Verify your current email before choosing a new one',
        path: ['currentEmailProof'],
      })
    }
  })

export type GenerateChangeEmailOtpInput = z.infer<typeof generateChangeEmailOtpSchema>
export type VerifyChangeEmailOtpInput = z.infer<typeof verifyChangeEmailOtpSchema>
export type ChangeEmailPurpose = z.infer<typeof changeEmailPurposeSchema>
