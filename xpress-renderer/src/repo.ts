import { ObjectId } from 'mongodb';
import { getDb } from './db';
import * as siteRepository from './repositories/site-repository';
import { getRequestCachedSite } from './request-context';
import { getStoreCountry } from './lib/store-currency';

export async function getSiteFromHost(host: string) {
    const cached = getRequestCachedSite(host);
    if (cached !== undefined) {
        return cached;
    }

    let project: any = null;
    let endpoint: any = null;
    let themePreview: string | null = null;
    let themeBranch: string | null = null;
    let useStagingPages = false;
    
    if (host.endsWith(`.${process.env.PREVIEW_BASE_DOMAIN}`)) {
        endpoint = await getDb().collection('preview_endpoints').findOne({ _id: ObjectId.createFromHexString(host.split('.')[0]) });
        if (!endpoint) {
            return null;
        }

        if (endpoint.type === 'editor-preview' || endpoint.type === 'cli-preview') {
            useStagingPages = true;
        }

        if (endpoint.type !== 'editor-preview') {
            themePreview = endpoint.templateSlug;
            themeBranch = endpoint.templateBranch;
        }
    }

    if (endpoint) {
        project = await siteRepository.findById(endpoint.siteId);
    } else {
        project = await siteRepository.findByDomain(host);
    }

    if (!project) {
        return null;
    }

    const mainBranch =
        project.site?.branches?.find((b: any) => b?.slug === 'main') ||
        project.site?.branches?.[0];
    const contactEmail = String(mainBranch?.meta?.contact?.email || '').trim();
    const contactPhone = String(mainBranch?.meta?.contact?.phone || '').trim();
    const country = getStoreCountry(project);

    return {
        _id: project._id,
        title: project.title,
        companyName: project.companyName,
        createdBy: project.createdBy,
        access: project.access || [],
        themePreview,
        themeBranch,
        useStagingPages,
        previewType: endpoint?.type ?? null,
        temporarilyClosed: project.temporarilyClosed,
        logoUrl: project.logoUrl || '',
        contactEmail,
        contactPhone,
        currencySymbol: country.currencySymbol,
        countryCode: country.countryCode,
    };
}
