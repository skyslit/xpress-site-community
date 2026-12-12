import { ObjectId } from 'mongodb';
import moment from 'moment';
import { xpressSecurity } from '@skyslit/xpress-defense';
import { getDb } from '../../db';
import { buildPrimaryDomain } from '../../lib/get-base-domain';
import { createCompanySlug } from './slug';
import { ensureTrialCustomer } from './site-subscription';
import type { BuiltStoreAddress, CreateStorePayload } from './types';
import { getCountryByCode } from './countries';

export async function createStoreSiteData(
    userId: string,
    payload: CreateStorePayload,
    storeAddress?: BuiltStoreAddress,
) {
    const companySlug = await createCompanySlug(payload.companyName);

    const user: any = await getDb().collection('users').findOne({ _id: new ObjectId(userId) });
    if (!user) {
        throw new Error('User not found');
    }

    if (payload.howHeardAboutUs && !user.howHeardAboutUs) {
        const howHeardAboutUs: { source: string; detail?: string; at: Date } = {
            source: payload.howHeardAboutUs,
            at: new Date(),
        };
        if (payload.howHeardAboutUs === 'other' && payload.howHeardAboutUsDetail?.trim()) {
            howHeardAboutUs.detail = payload.howHeardAboutUsDetail.trim();
        }
        await getDb().collection('users').updateOne(
            { _id: new ObjectId(userId) },
            { $set: { howHeardAboutUs } },
        );
    }

    const userRole = user.roles?.includes('PARTNER') ? 'PARTNER' : 'USER';
    const country = getCountryByCode(storeAddress?.countryCode);

    const website = {
        site: {
            type: 'site',
            contents: [
                {
                    type: 'page',
                    slug: 'home',
                    contents: [],
                    meta: {
                        title: 'Home',
                    },
                },
            ],
            headers: {
                contents: {
                    tagline: 'My Site Description',
                    description: 'My Site Description',
                    logo: '',
                    banner: '',
                    visibleToAllBranches: true,
                },
                meta: {},
            },
            meta: {
                domains: [
                    {
                        type: 'primary',
                        domain: buildPrimaryDomain(companySlug),
                    },
                ],
                primaryColor: '#2BA26F',
                primaryColorName: 'Green',
                templateId: 'default',
                socialMediaUrls: {
                    facebook: 'https://www.facebook.com/xpress.site',
                    instagram: 'https://www.instagram.com/xpress.site',
                    whatsapp: '910000000000',
                },
                announcements: {
                    enabled: true,
                    whatsappEnabled: true,
                    socialEnabled: true,
                    animation: 'marquee',
                    texts: [
                        { text: 'Use this area to announce something, like...' },
                        { text: 'Sale is live! Save up to 30% - Shop Now' },
                        { text: 'Go to Design tab > Announcements to edit this message' },
                    ],
                },
            },
            branches: [
                {
                    meta: {
                        title: 'Main',
                        address: storeAddress
                            ? {
                                addressLine1: storeAddress.fullAddress,
                                addressLine2: '',
                                city: storeAddress.city,
                                state: storeAddress.state,
                                pin: storeAddress.pincode,
                            }
                            : {},
                        contact: {
                            email: user.email,
                            ...(storeAddress?.phone && { phone: storeAddress.phone }),
                        },
                        location: {},
                        workingHours: [],
                    },
                    slug: 'main',
                },
            ],
            currentWebsite: '',
        },
        createdBy: String(user._id),
        createdByRole: userRole,
        access: [
            {
                role: userRole,
                userId,
                email: user.email,
            },
        ],
        createdAt: moment.utc().toDate(),
        ownerName: '',
        title: payload.companyName,
        companyName: payload.companyName,
        slug: companySlug,
        meta: {
            gstin: '',
            businessCategory: payload.businessCategory || '',
            businessName: payload.companyName,
            productsAndServices: '',
            country: country.countryName,
            countryCode: country.countryCode,
            dialCode: country.dialCode,
            currencySymbol: country.currencySymbol,
            currencyIso: country.currencyIso,
            currencyLabel: country.currencyLabel,
            state: storeAddress?.state || '',
        },
        status: 'Completed',
        lastStep: 1,
        siteType: 'store',
        ecommerceEnabled: true,
        siteLaunched: false,
        storeSetup: {
            logo: false,
            products: false,
            websiteCustomized: false,
            shared: false,
        },
        redirectToRenderer: true,
        createdPlatform: payload.platform || null,
        createdDeviceModel: payload.deviceModel || null,
    };

    const result = await getDb().collection('sites').insertOne(website);

    await xpressSecurity.acl.attachSiteRoles(String(result.insertedId), String(userId), ['owner']);

    const insertedWebsite = await getDb().collection('sites').findOne({ _id: result.insertedId });
    if (insertedWebsite?._id) {
        try {
            await ensureTrialCustomer(String(insertedWebsite._id), userId, insertedWebsite.createdAt);
        } catch (error) {
            console.error('Failed to create trial customer:', error);
        }
    }

    return insertedWebsite;
}
