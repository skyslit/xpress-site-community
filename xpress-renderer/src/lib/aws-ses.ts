import fs from 'fs';
import path from 'path';
import { xpressSecurity } from '@skyslit/xpress-defense';
import { logCaught } from './story-log';

function isDebugEnabled() {
  return String(process.env.EMAIL_DEBUG || '').toLowerCase() === 'true';
}

/**
 * Send email using HTML/text template files with {{placeholders}}.
 * Templates are loaded from: templates/email-templates/{templateName}.(html|txt)
 */
export const sendTemplatedEmail = async (
  siteId: string,
  templateName: string,
  data: Record<string, string | number>,
  to: string,
  subject: string,
  from?: string,
  replyTo?: string,
  enforceReplyTo?: boolean,
): Promise<string> => {
  try {
    const htmlTemplatePath = path.join(process.cwd(), 'templates', 'email-templates', `${templateName}.html`);
    const textTemplatePath = path.join(process.cwd(), 'templates', 'email-templates', `${templateName}.txt`);

    const debug = isDebugEnabled();
    if (debug) {
      console.log('[EMAIL_DEBUG] sendTemplatedEmail called', {
        templateName,
        to,
        subject,
        from: from || process.env.FROM_EMAIL || 'noreply@xpress.site',
        replyTo: replyTo || '',
        htmlTemplatePath,
        textTemplatePath,
        hasHtmlTemplate: fs.existsSync(htmlTemplatePath),
        hasTextTemplate: fs.existsSync(textTemplatePath),
      });
    }

    if (!fs.existsSync(htmlTemplatePath)) {
      throw new Error(`HTML template file not found: ${htmlTemplatePath}`);
    }

    const htmlBody = fs.readFileSync(htmlTemplatePath, 'utf8');
    const textBody = fs.existsSync(textTemplatePath) ? fs.readFileSync(textTemplatePath, 'utf8') : '';

    let processedSubject = subject;
    let processedHtmlBody = htmlBody;
    let processedTextBody = textBody;

    // Replace placeholders in the format {{key}}
    Object.entries(data).forEach(([key, value]) => {
      const placeholder = new RegExp(`{{${key}}}`, 'g');
      processedSubject = processedSubject.replace(placeholder, String(value));
      processedHtmlBody = processedHtmlBody.replace(placeholder, String(value));
      if (processedTextBody) {
        processedTextBody = processedTextBody.replace(placeholder, String(value));
      }
    });

    const payload = {
      from: from || process.env.FROM_EMAIL || 'noreply@xpress.site',
      to: [to],
      subject: processedSubject,
      body: {
        html: processedHtmlBody,
        text: processedTextBody,
      },
      replyTo: replyTo ? [replyTo] : undefined,
      siteId: siteId,
      enforceReplyTo: typeof enforceReplyTo === 'boolean' ? enforceReplyTo : true,
    }

    const emailResult = await xpressSecurity.communication.sendEmail(payload);
    
    return emailResult.messageId;
  } catch (error: any) {
    const awsError = error as any
    logCaught('Send email failed', error, {
      templateName,
      code: awsError?.code,
      statusCode: awsError?.statusCode,
    }, { siteId });
    // Extract AWS error details for better debugging
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    // Build a more detailed error message
    let detailedMessage = `Failed to send email: ${errorMessage}`;
    
    if (awsError?.code) {
      detailedMessage += ` (AWS Code: ${awsError.code})`;
    }
    
    if (awsError?.statusCode) {
      detailedMessage += ` (HTTP ${awsError.statusCode})`;
    }
    
    // Common AWS SES errors with helpful hints
    if (awsError?.code === 'InvalidClientTokenId' || awsError?.code === 'SignatureDoesNotMatch') {
      detailedMessage += ' - Check your AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY are correct';
    } else if (awsError?.code === 'InvalidParameterValue' && errorMessage.includes('security token')) {
      detailedMessage += ' - If using temporary credentials, ensure AWS_SESSION_TOKEN is set. If using permanent credentials, do not set AWS_SESSION_TOKEN';
    } else if (awsError?.code === 'MessageRejected') {
      detailedMessage += ' - Check that sender email/domain is verified in SES and recipient is verified (if in sandbox mode)';
    }
    
    if (isDebugEnabled()) {
      console.error('[EMAIL_DEBUG] AWS SES error details', {
        code: awsError?.code,
        statusCode: awsError?.statusCode,
        requestId: awsError?.requestId,
        message: errorMessage,
        region: awsError?.region,
      });
    }
    
    throw new Error(detailedMessage);
  }
};
