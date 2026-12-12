import { parse } from 'tldts';
import { getDb } from '../../db';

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

function isApexDomain(domain: string): boolean {
    const raw = (domain || '').trim();
    if (!raw) {
        return false;
    }

    if (raw === `apex.${process.env.BASE_DOMAIN}`) {
        return true;
    }

    const { domain: registrable, subdomain } = parse(raw, { mixedInputs: true });
    return Boolean(registrable && subdomain === '');
}

async function deleteCloudflareCustomHostname(cfDomainId: string): Promise<void> {
    const zoneId = process.env.CLOUDFLARE_ZONE_ID;
    const apiToken = process.env.CLOUDFLARE_API_TOKEN;

    if (!zoneId || !apiToken) {
        throw new Error('Cloudflare credentials are not configured');
    }

    const response = await fetch(
        `https://api.cloudflare.com/client/v4/zones/${zoneId}/custom_hostnames/${cfDomainId}`,
        {
            method: 'DELETE',
            headers: {
                Authorization: `Bearer ${apiToken}`,
                'Content-Type': 'application/json',
            },
        },
    );

    if (response.status === 404) {
        return;
    }

    if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(`Cloudflare custom hostname delete failed (${response.status}): ${body}`);
    }
}

export async function deleteDomainRecords(
    siteId: string,
    domainInput: string,
): Promise<{ deletedCount: number; targets: string[] }> {
    if (!siteId || typeof siteId !== 'string') {
        throw new Error('siteId is required');
    }
    if (!domainInput || typeof domainInput !== 'string') {
        throw new Error('domain is required');
    }

    const domain = normalizeDomain(domainInput);
    if (!domain || domain.indexOf('.') === -1) {
        throw new Error('Invalid domain');
    }

    const collection = getDb().collection('domains');

    let targets: string[];
    if (isSubdomain(domain) && !domain.startsWith('www.')) {
        targets = [domain];
    } else {
        const info = parse(domain);
        const apex = info.domain || (domain.startsWith('www.') ? domain.substring(4) : domain);
        targets = [apex, `www.${apex}`];
    }

    const toDeleteQuery = { siteId, domain: { $in: targets } };
    const docsToDelete = await collection.find(toDeleteQuery).toArray();

    for (const doc of docsToDelete) {
        if (isApexDomain(doc.domain)) {
            continue;
        }

        if (doc.cf_domain_id) {
            await deleteCloudflareCustomHostname(String(doc.cf_domain_id));
        }
    }

    if (docsToDelete.length > 0) {
        const deletedCollection = getDb().collection('deleted_domains');
        const archiveDocs = docsToDelete.map((doc: Record<string, unknown>) => {
            const { _id, ...rest } = doc;
            return { ...rest, originalId: _id, deletedAt: new Date() };
        });
        await deletedCollection.insertMany(archiveDocs);
    }

    const result = await collection.deleteMany(toDeleteQuery);

    return { deletedCount: result.deletedCount, targets };
}
