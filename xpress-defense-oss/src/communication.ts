import { SESv2Client, SendEmailCommandInput, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { getRedisClient } from "./redis";
import { parseOneAddress } from 'email-addresses';
import blacklistedEmailDomains from '../data/blacklisted-email-domains.json';
import disposableDomains from "disposable-email-domains";
import ejs from 'ejs';
import fs from 'fs';
import { getDb } from "./db";
import { ObjectId } from "mongodb";

const MAX_EMAIL_SEND_RATE_PER_HOUR = 7;

let _sesClient: SESv2Client = null;

const getSesClient = () => {
    if (_sesClient) {
        return _sesClient;
    }

    if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
        throw new Error('AWS_ACCESS_KEY_ID, and AWS_SECRET_ACCESS_KEY must be set for sending emails');
    }

    _sesClient = new SESv2Client({ 
        region: process.env.AWS_REGION || 'ap-south-1',
        credentials: {
            accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
            secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || ''
        }
    });

    return _sesClient;
};

export type SendEmailOptions = {
    from?: string;
    to: string[];
    cc?: string[];
    bcc?: string[];
    replyTo?: string[];
    subject: string;
    purpose?: string;
    body: {
        html: string;
        text?: string;
    };
    siteId?: string;
    enforceReplyTo?: boolean;
};

type SendEmailResult = {
    success: boolean;
    approvedToAddresses: string[];
    blockedToAddresses: { address: string, reason: string }[];
    messageId?: string;
    message?: string;
}

function isBlacklistedEmailDomain(domain: string) {
    return blacklistedEmailDomains.includes(domain) || disposableDomains.includes(domain);
}

async function canSendEmail(email: string, options: SendEmailOptions) {
    const redis = await getRedisClient();
    const key = `email-sent:rate:${email}:${options.purpose}`;
    const count = Number(await redis.incr(key));

    if (count === 1) {
        await redis.expire(key, 15 * 60); // 15 minutes window
    }

    if (count > MAX_EMAIL_SEND_RATE_PER_HOUR) {
        return false;
    }

    return true;
}

async function scanToAddresses(addresses: string[], options: SendEmailOptions) {
    let approvedAddresses: string[] = [];
    let blockedAddresses: { address: string, reason: string }[] = [];
    const seenEmails = new Set<string>();

    for (const address of addresses) {
        const parsedAddress = parseOneAddress({
            input: address,
        });

        if (!parsedAddress || parsedAddress.type !== "mailbox") {
            // Invalid email address
            continue;
        }
        
        const rawEmail = parsedAddress.address;
        const normalizedEmail = rawEmail.toLowerCase();

        if (seenEmails.has(normalizedEmail)) {
            continue;
        }
        seenEmails.add(normalizedEmail);

        const emailDomain = parsedAddress.domain;
        const isBlacklisted = isBlacklistedEmailDomain(emailDomain);

        if (isBlacklisted === true) {
            blockedAddresses.push({ address: rawEmail, reason: `Email provider (@${emailDomain}) is blacklisted. If this seems like a mistake, please contact our support team.` });
        } else {
            if (rawEmail) {
                if (await canSendEmail(rawEmail, options)) {
                    approvedAddresses.push(address);
                } else {
                    blockedAddresses.push({ address: rawEmail, reason: `Maximum email send rate per hour exceeded for ${rawEmail}. Please try again later.` });
                }
            }
        }
    }

    return {
        approvedAddresses,
        blockedAddresses,
    };
}


let templateFileCache: Record<string, string> = {};
export async function renderTemplateFile(templatePath: string, data: Record<string, string | number>) {
    let template = '';
    if (templateFileCache[templatePath]) {
        template = templateFileCache[templatePath];
    } else {
        template = await fs.promises.readFile(templatePath, 'utf8');
        templateFileCache[templatePath] = template;
    }

    return renderTemplate(template, data);
}

export async function renderTemplate(template: string, data: Record<string, string | number>) {
    return ejs.render(template, data);
}

export async function sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
    const result: SendEmailResult = {
        success: false,
        approvedToAddresses: [],
        blockedToAddresses: [],
        messageId: null
    };

    if (!options.purpose) {
        options.purpose = 'general';
    }

    const sesClient = getSesClient();
    const { approvedAddresses, blockedAddresses } = await scanToAddresses(options.to, options);

    result.approvedToAddresses = approvedAddresses;
    result.blockedToAddresses = blockedAddresses;

    if (result.approvedToAddresses.length === 0) {
        result.message = 'No valid email addresses found in the approved list of to addresses';
        return result;
    }

    const params: SendEmailCommandInput = {
        FromEmailAddress: options.from || process.env.FROM_EMAIL || `noreply@xpress.site`,
        Destination: {
            ToAddresses: result.approvedToAddresses,
            ...(options.cc && {
                CcAddresses: options.cc,
            }),
            ...(options.bcc && {
                BccAddresses: options.bcc,
            }),
        },
        ReplyToAddresses: options.replyTo ? options.replyTo : undefined,
        Content: {
            Simple: {
                Subject: {
                    Data: options.subject,
                    Charset: 'UTF-8',
                },
                Body: {
                    Html: {
                        Data: options.body.html,
                        Charset: 'UTF-8',
                    },
                    ...(options.body.text && {
                        Text: {
                            Data: options.body.text,
                            Charset: 'UTF-8',
                        },
                    }),
                },
            },
        },
    };

    if (options.enforceReplyTo === true) {
        let replyToAddress: string = null;
        if (!options.siteId) {
            throw new Error('enforceReplyTo is true, but siteId is not provided');
        }

        const db = await getDb();
        const site: any = await db.collection('sites').findOne({ _id: ObjectId.createFromHexString(options.siteId) });
        if (!site) {
            throw new Error('Site not found for finding reply to address');
        }

        if (!replyToAddress) {
            if (!site?.createdBy) {
                throw new Error('Site owner not found for finding reply to address');
            }

            const siteOwner: any = await db.collection('users').findOne({ _id: ObjectId.createFromHexString(site.createdBy) });
            if (!siteOwner) {
                throw new Error('Site owner not found for finding reply to address');
            }

            replyToAddress = siteOwner?.email;
        }

        if (!replyToAddress) {
            throw new Error('Reply to address not found for finding reply to address');
        }

        if (!Array.isArray(params.ReplyToAddresses)) {
            params.ReplyToAddresses = [];
        }

        params.ReplyToAddresses.push(replyToAddress);
    }

    const response = await sesClient.send(new SendEmailCommand(params));
    result.messageId = response.MessageId;

    result.success = blockedAddresses.length === 0;

    return result;
}