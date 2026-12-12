import fs from 'fs';
import path from 'path';
import { xpressSecurity } from '@skyslit/xpress-defense';

const FROM_EMAIL = process.env.FROM_EMAIL || 'noreply@xpress.site';

function getTemplateDir(templateName: string): string {
    const fromRoot = path.join(process.cwd(), 'email-templates');
    const fromBuild = path.join(__dirname, '..', 'email-templates');
    const fromSrc = path.join(process.cwd(), 'src', 'email-templates');
    if (fs.existsSync(path.join(fromRoot, `${templateName}.html`))) return fromRoot;
    if (fs.existsSync(path.join(fromBuild, `${templateName}.html`))) return fromBuild;
    if (fs.existsSync(path.join(fromSrc, `${templateName}.html`))) return fromSrc;
    return fromRoot;
}

export interface SendEmailOptions {
    toEmail: string;
    templateName: string;
    subject: string;
}

/** Full result from SES sendEmail (e.g. MessageId). Caller can save this to email_acks. */
export interface SendEmailResult {
    MessageId: string;
}

/**
 * Generic send email: loads HTML template, sends via SES.
 * Returns full result. Caller should persist to email_acks (e.g. save result + metadata).
 */
export async function sendEmail(options: SendEmailOptions): Promise<any> {
    const { toEmail, templateName, subject } = options;
    const dir = getTemplateDir(templateName);
    const htmlBody = fs.readFileSync(path.join(dir, `${templateName}.html`), 'utf8');

    const emailResult = await xpressSecurity.communication.sendEmail({
        from: FROM_EMAIL,
        to: [toEmail],
        subject: subject,
        body: {
            html: htmlBody,
        },
    });

    return emailResult;
}
