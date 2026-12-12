import { kebabCase } from 'case-anything';
import moment from 'moment';
import { ObjectId } from 'mongodb';
import { parse } from 'tldts';
import { xpressSecurity, xpressDomains } from '@skyslit/xpress-defense';
import { getDb } from '../../db';
import getBaseDomain from '../../lib/get-base-domain';
import { isReservedKeyword } from '../../data/reserved-keywords';
import { deleteDomainRecords } from './delete-domain';

const SUPPORTED_TLDS = [
    '.in',
    '.co.in',
    '.com',
    '.net',
    '.org',
    '.biz',
    '.store',
    '.shop',
    '.online',
    '.info',
    '.me',
    '.co',
    '.asia',
];

const TLD_MATCH_ORDER = [...SUPPORTED_TLDS].sort((a, b) => b.length - a.length);

function normalizeDomain(raw: string): string {
    let d = (raw || '').trim().toLowerCase();
    d = d.replace(/^https?:\/\//, '');
    d = d.replace(/\/.*$/, '');
    return d;
}

function isSubdomain(domain: string): boolean {
    const info = parse(domain);
    return Boolean(info.subdomain) && !domain.startsWith('www.');
}

function generateNumericCode(length: number = 4): string {
    const chars = '0123456789';
    let code = '';
    for (let i = 0; i < length; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
}

function parseExpires(expires: unknown): moment.Moment | null {
    if (!expires) return null;

    if (expires instanceof Date) {
        const parsed = moment(expires);
        return parsed.isValid() ? parsed.startOf('day') : null;
    }

    const str = String(expires).trim();
    if (!str) return null;

    const parsed = moment(str, 'MM/DD/YYYY', true);
    if (parsed.isValid()) return parsed.startOf('day');

    const fallback = moment(str);
    return fallback.isValid() ? fallback.startOf('day') : null;
}

function extractTldFromDomain(domain: string): string {
    if (domain.indexOf('.') === -1) {
        return '.in';
    }

    return TLD_MATCH_ORDER.find((tld) => domain.endsWith(tld)) || '.in';
}

function getRenewalPrice(tld: string, renewPrices: Array<{ Name?: string; price?: Array<{ Price?: number }> }>): number | undefined {
    const renewalPrice = renewPrices.find((p) => `.${p.Name}` === tld);

    if (!renewalPrice?.price?.length) {
        return undefined;
    }

    const price = xpressDomains.convertToInr(Number(renewalPrice.price[0].Price));
    if (isNaN(price)) {
        return undefined;
    }

    return price;
}

export async function addCustomDomain(siteId: string, input: string) {
    const domain = normalizeDomain(input);
    if (!domain || domain.indexOf('.') === -1) {
        return { success: false as const, status: 400, error: 'Invalid domain' };
    }

    const domainsCollection = getDb().collection('domains');
    const sitesCollection = getDb().collection('sites');

    const info = parse(domain);
    const isSub = Boolean(info.subdomain) && !domain.startsWith('www.');
    const domainToStore = isSub ? domain : (domain.startsWith('www.') ? domain : `www.${domain}`);

    const site = await sitesCollection.findOne({ _id: new ObjectId(siteId) });
    if (!site) {
        return { success: false as const, status: 404, error: 'Site not found' };
    }

    const existingDomains = site?.site?.meta?.domains || [];
    const domainExists = existingDomains.some(
        (d: { domain: string }) => d.domain.toLowerCase() === domainToStore.toLowerCase(),
    );

    if (domainExists) {
        return {
            success: true as const,
            domain: domainToStore,
            message: 'Domain already exists in site',
        };
    }

    let targets: string[];
    if (isSubdomain(domain) && !domain.startsWith('www.')) {
        targets = [domain];
    } else {
        const parsed = parse(domain);
        const apex = parsed.domain || (domain.startsWith('www.') ? domain.substring(4) : domain);
        targets = [apex, `www.${apex}`];
    }

    const docs = targets.map((d) => ({
        domain: d,
        siteId,
        status: 'pending-validation',
        challengeResponse: 'test-response',
        challengeToken: 'test-token',
        createdAt: moment().utc().toDate(),
    }));

    try {
        const insertResult = await domainsCollection.insertMany(docs, { ordered: false });

        await sitesCollection.updateOne(
            { _id: new ObjectId(siteId) },
            {
                $push: {
                    'site.meta.domains': {
                        domain: domainToStore,
                        type: 'custom',
                    },
                } as any,
                $set: {
                    updatedAt: moment().utc().toDate(),
                },
            },
        );

        return {
            success: true as const,
            domain: domainToStore,
            domains: targets,
            insertedCount: insertResult.insertedCount,
        };
    } catch (error: unknown) {
        const mongoError = error as { code?: number };
        if (mongoError?.code === 11000) {
            const existing = await domainsCollection.find({ domain: { $in: targets } }).toArray();
            return {
                success: true as const,
                domain: domainToStore,
                insertedCount: 0,
                duplicates: targets,
                existing,
            };
        }

        console.error('Failed to add domain:', error);
        return { success: false as const, status: 500, error: 'Failed to add domain' };
    }
}

export async function verifySiteDomains(siteId: string) {
    const docs = await getDb().collection('domains').find({ siteId }).toArray();
    const results = docs.map((doc) => ({
        domain: doc.domain,
        isVerified: doc.status === 'issued',
    }));
    const verified = results.length > 0 && results.every((r) => r.isVerified);

    return { success: true as const, verified, results };
}

export async function deleteCustomDomain(siteId: string, domainInput: string) {
    try {
        const { deletedCount, targets } = await deleteDomainRecords(siteId, domainInput);

        await getDb().collection('sites').updateOne(
            { _id: new ObjectId(siteId) },
            {
                $pull: {
                    'site.meta.domains': {
                        domain: domainInput,
                    },
                } as any,
                $set: {
                    updatedAt: moment().utc().toDate(),
                },
            },
        );

        return { success: true as const, deletedCount, targets };
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Delete failed';
        return { success: false as const, status: 400, error: message };
    }
}

export async function updateSiteSlug(siteId: string, slug: string) {
    if (!slug || typeof slug !== 'string' || slug.trim() === '') {
        return { success: false as const, status: 400, error: 'slug is required and must be a non-empty string' };
    }

    let normalizedSlug = kebabCase(slug.trim());

    if (!/^[a-z0-9-]+$/.test(normalizedSlug)) {
        return {
            success: false as const,
            status: 400,
            error: 'Slug can only contain lowercase letters, numbers, and hyphens',
        };
    }

    const collection = getDb().collection('sites');
    const existingSite = await collection.findOne({ _id: new ObjectId(siteId) });

    if (!existingSite) {
        return { success: false as const, status: 404, error: 'Site not found' };
    }

    if (isReservedKeyword(normalizedSlug)) {
        const baseSlug = normalizedSlug;
        const maxAttempts = 100;
        let attempts = 0;

        while (attempts < maxAttempts) {
            const code = generateNumericCode(4);
            const finalSlug = `${baseSlug}-${code}`;

            const existingSiteWithSlug = await collection.findOne({
                slug: finalSlug,
                _id: { $ne: new ObjectId(siteId) },
            });

            if (!existingSiteWithSlug) {
                normalizedSlug = finalSlug;
                break;
            }
            attempts++;
        }

        if (attempts >= maxAttempts) {
            return {
                success: false as const,
                status: 400,
                error: 'Unable to generate unique slug for reserved keyword after maximum attempts',
            };
        }
    } else {
        const existingSiteWithSlug = await collection.findOne({
            slug: normalizedSlug,
            _id: { $ne: new ObjectId(siteId) },
        });

        if (existingSiteWithSlug) {
            return {
                success: false as const,
                status: 409,
                error: 'This domain name is already taken. Please choose a different one.',
            };
        }
    }

    const baseDomain = getBaseDomain();
    const newDomain = `${normalizedSlug}.${baseDomain}`;

    const result = await collection.updateOne(
        { _id: new ObjectId(siteId) },
        {
            $set: {
                slug: normalizedSlug,
                'site.meta.domains.$[primaryDomain].domain': newDomain,
                updatedAt: moment().utc().toDate(),
            },
        },
        {
            arrayFilters: [{ 'primaryDomain.type': 'primary' }],
        },
    );

    if (result.matchedCount === 0) {
        return { success: false as const, status: 404, error: 'Site not found' };
    }

    return {
        success: true as const,
        slug: normalizedSlug,
        domain: newDomain,
        modifiedCount: result.modifiedCount,
    };
}

export async function getDomainRenewalAlert(siteId: string) {
    const [purchasedDomains, now] = await Promise.all([
        getDb().collection('purchased_domains').find(
            { siteId },
            { projection: { domain: 1, 'data.Expires': 1 } },
        ).toArray(),
        xpressSecurity.simulations.getNow(),
    ]);

    const today = moment(now).utcOffset(330).startOf('day');
    const cutoff = today.clone().add(30, 'days');

    const expiringDomains = purchasedDomains
        .map((item) => {
            const expires = parseExpires(item?.data?.Expires);
            if (!expires || expires.isAfter(cutoff)) return null;

            const domain = String(item.domain || '').trim().toLowerCase();
            if (!domain) return null;

            return {
                domain,
                expiresAt: expires.format('YYYY-MM-DD'),
                daysRemaining: expires.diff(today, 'days'),
            };
        })
        .filter((item): item is { domain: string; expiresAt: string; daysRemaining: number } => Boolean(item?.domain))
        .sort((a, b) => a.daysRemaining - b.daysRemaining);

    if (expiringDomains.length === 0) {
        return {
            success: true as const,
            needsRenewal: false,
            domains: [],
        };
    }

    const tldNames = new Set(
        expiringDomains.map((item) => extractTldFromDomain(item.domain).slice(1)),
    );

    const pricingDoc = await getDb().collection('namecheap_pricing').findOne(
        { type: 'default' },
        { projection: { 'categories.renew': 1 } },
    );
    const renewPrices = (pricingDoc?.categories?.renew || []).filter(
        (item: { Name?: string }) => item?.Name && tldNames.has(item.Name),
    );

    const domains = expiringDomains.map((item) => {
        const price = getRenewalPrice(extractTldFromDomain(item.domain), renewPrices);
        return {
            ...item,
            ...(price !== undefined ? { price } : {}),
        };
    });

    return {
        success: true as const,
        needsRenewal: domains.length > 0,
        domains,
    };
}
