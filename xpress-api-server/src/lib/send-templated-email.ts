import fs from 'fs'
import path from 'path'
import { xpressSecurity } from '@skyslit/xpress-defense'

export async function sendTemplatedEmail(
  templateName: string,
  data: Record<string, string | number>,
  to: string,
  subject: string,
  from?: string,
  cc?: string[],
  enforceReplyTo = true,
  siteId?: string,
): Promise<string> {
  const templatesDir = path.join(process.cwd(), 'templates', 'email-templates')
  const htmlTemplatePath = path.join(templatesDir, `${templateName}.html`)
  const textTemplatePath = path.join(templatesDir, `${templateName}.txt`)

  if (!fs.existsSync(htmlTemplatePath)) {
    throw new Error(`HTML template file not found: ${htmlTemplatePath}`)
  }

  let htmlBody = fs.readFileSync(htmlTemplatePath, 'utf8')
  let textBody = fs.existsSync(textTemplatePath)
    ? fs.readFileSync(textTemplatePath, 'utf8')
    : ''

  let processedSubject = subject
  let processedHtmlBody = htmlBody
  let processedTextBody = textBody

  for (const [key, value] of Object.entries(data)) {
    const placeholder = new RegExp(`{{${key}}}`, 'g')
    processedSubject = processedSubject.replace(placeholder, String(value))
    processedHtmlBody = processedHtmlBody.replace(placeholder, String(value))
    if (processedTextBody) {
      processedTextBody = processedTextBody.replace(placeholder, String(value))
    }
  }

  const ccAddresses = (cc || [])
    .map((email) => email.trim())
    .filter((email) => email.length > 0 && email.toLowerCase() !== to.trim().toLowerCase())

  const emailResult = await xpressSecurity.communication.sendEmail({
    from: from || process.env.FROM_EMAIL || 'noreply@xpress.site',
    to: [to],
    ...(ccAddresses.length > 0 ? { cc: ccAddresses } : {}),
    subject: processedSubject,
    body: {
      html: processedHtmlBody,
      text: processedTextBody,
    },
    enforceReplyTo: enforceReplyTo,
    siteId,
  })

  if (emailResult.success === false) {
    throw new Error(
      emailResult.blockedToAddresses.map((address) => address.reason).join(', '),
    )
  }

  return emailResult.messageId || ''
}
