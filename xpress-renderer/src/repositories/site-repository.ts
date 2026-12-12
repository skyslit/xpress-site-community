import { getDb } from '../db';
import { ObjectId } from 'mongodb';
import { getAssetUrl } from '../renderer-utils/get-asset-url';
import { isStandaloneMode } from '../utils/standalone-mode';

/**
 * Ensures a URL has http/https protocol
 * Internal function used by the repository
 */
function ensureHttp(url: string): string {
    if (!url || typeof url !== 'string') return '';
    if (url.startsWith('http://') || url.startsWith('https://')) {
        return url;
    }
    return `https://${url}`;
}

/**
 * Formats WhatsApp number by removing spaces, dashes, parentheses, and plus signs
 * Internal function used by the repository
 */
function formatWhatsappUrl(raw: string): string {
    if (!raw || typeof raw !== 'string') return '';
    return raw.replace(/[\s\-\(\)\+]/g, '');
}

/**
 * Enriches a site document with formatted social media URLs and logo URL
 * Internal function used by the repository
 */
function enrichSite(site: any): any {
    if (!site) return site;
    
    const siteId = site._id?.toString() || '';
    const socialMediaUrls = site?.site?.meta?.socialMediaUrls || {};
    
    // Format all social media URLs
    const formattedSocialMediaUrls: Record<string, string> = {};
    const platforms = ['facebook', 'instagram', 'twitter', 'youtube', 'whatsapp', 'linkedin'];
    
    for (const platform of platforms) {
        const raw = (socialMediaUrls[platform] || '').trim();
        
        if (!raw) {
            formattedSocialMediaUrls[platform] = '';
            continue;
        }
        
        if (platform === 'whatsapp') {
            // Format WhatsApp URL as https://wa.me/{number}
            const formatted = formatWhatsappUrl(raw);
            formattedSocialMediaUrls[platform] = formatted ? `https://wa.me/${formatted}` : '';
        } else {
            // Format other URLs with ensureHttp
            formattedSocialMediaUrls[platform] = ensureHttp(raw);
        }
    }
    
    // Extract WhatsApp widget URL for convenience
    const whatsappRaw = (socialMediaUrls?.whatsapp || '').trim();
    const whatsappWidgetUrl = whatsappRaw 
        ? `https://wa.me/${formatWhatsappUrl(whatsappRaw)}` 
        : null;
    
    // Extract and format logo URL
    const rawLogo = site?.site?.headers?.contents?.logo;
    let logoUrl = null;
    
    if (rawLogo && typeof rawLogo === 'object' && rawLogo.imageId && typeof rawLogo.imageId === 'string' && rawLogo.imageId.trim() !== '' && siteId) {
        // Logo is an object with imageId
        logoUrl = getAssetUrl(siteId, rawLogo.imageId);
    } else if (rawLogo && typeof rawLogo === 'string' && rawLogo.trim() !== '') {
        // Logo is already a URL string
        logoUrl = rawLogo;
    }
    // If no logo URL, logoUrl remains null (templates can use placeholder)
    
    return {
        ...site,
        formattedSocialMediaUrls,
        whatsappWidgetUrl,
        logoUrl
    };
}

const getCollection = () => getDb().collection('sites');

/**
 * Find a single site by query and enrich with formatted social media URLs.
 * Soft-deleted sites are excluded so the storefront treats them as missing.
 */
export async function findOne(query: any): Promise<any | null> {
    const site = await getCollection().findOne({
        ...query,
        isDeleted: { $ne: true },
    });
    return enrichSite(site);
}

/**
 * Find a site by ID and enrich with formatted social media URLs
 */
export async function findById(id: string | ObjectId): Promise<any | null> {
    const siteId = typeof id === 'string' ? ObjectId.createFromHexString(id) : id;
    return findOne({ _id: siteId });
}

/**
 * Standalone mode: the single site of the deployment, i.e. the first
 * (oldest by _id) non-deleted document in the sites collection.
 */
export async function findStandaloneSite(): Promise<any | null> {
    const site = await getCollection().findOne(
        { isDeleted: { $ne: true } },
        { sort: { _id: 1 } },
    );
    return enrichSite(site);
}

/**
 * Find a site by domain and enrich with formatted social media URLs.
 * Only returns sites with active subscription (or no isSubscriptionActive field).
 * In standalone mode the domain is ignored and the deployment's single site is returned.
 */
export async function findByDomain(domain: string): Promise<any | null> {
    if (isStandaloneMode()) {
        return findStandaloneSite();
    }
    return findOne({
        'site.meta.domains.domain': domain,
        $or: [
            { isSubscriptionActive: { $ne: false } },
            { isSubscriptionActive: { $exists: false } }
        ]
    });
}

