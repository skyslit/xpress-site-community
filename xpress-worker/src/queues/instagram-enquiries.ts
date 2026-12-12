import { ObjectId } from "mongodb";
import { xpressQueue } from "@skyslit/xpress-defense";
import { getDb } from "../core/db";
import { saveEnquiries, updateEnquiryProcessStatus } from "../functions/instagram-enquiries/enquiries-storage";
import { Enquiry, extractEnquiries, identifyUsernameInStoryReply } from "../functions/instagram-enquiries/extract-enquiries";
import { findTracker } from "../functions/instagram-enquiries/find-tracker";
import { shouldRespond } from "../functions/instagram-enquiries/should-respond";
import { sendProducts } from "../functions/instagram-enquiries/send-products";
import { sendDm } from "../functions/instagram-enquiries/send-dm";
import { getRandomMessage } from "../functions/instagram-enquiries/get-random-message";
import { replyToComment } from "../functions/instagram-enquiries/reply-to-comment";
import { publicAssetUrl } from "../lib/storage";

const InstagramEnquiryQueue = new xpressQueue.Queue('instagram-enquiries');

const findHostname = (site: any) => {
    const hostname = (site?.site?.meta?.domains || []).find((domain: any) => domain?.type === 'primary')?.domain;
    return hostname;
}

export function getFileUrl(fileId: string, siteId: string): string {
    if (!fileId || !siteId) {
      return '';
    }
  
    const isDefault = String(fileId).startsWith('defl-');
    if (isDefault === true) {
      siteId = 'default-images';
      fileId = fileId.replace('defl-', '');
    }
  
    return publicAssetUrl(`${siteId}/${fileId}`);
  } 

class EnquiryProcessor {
    private enquiries: Array<Enquiry>;

    constructor(enquiries: Array<Enquiry>) {
        this.enquiries = enquiries;
    }

    private __cachedConnectedAccounts: any = {};
    async loadConnectedAccount(connectedInstagramUserId: string) {
        if (this.__cachedConnectedAccounts[connectedInstagramUserId]) {
            return this.__cachedConnectedAccounts[connectedInstagramUserId];
        }

        const db = getDb();
        this.__cachedConnectedAccounts[connectedInstagramUserId] = await db.collection('connected-accounts').findOne({ instagramUserId: connectedInstagramUserId, isActive: true });

        return this.__cachedConnectedAccounts[connectedInstagramUserId];
    }

    private __cachedSites: any = {};
    async loadSite(siteId: string) {
        if (this.__cachedSites[siteId]) {
            return this.__cachedSites[siteId];
        }

        const db = getDb();
        this.__cachedSites[siteId] = await db.collection('sites').findOne({ _id: ObjectId.createFromHexString(siteId), isSubscriptionActive: { $ne: false } });
        return this.__cachedSites[siteId];
    }

    private __cachedStoreSettings: any = {};
    async loadStoreSettings(siteId: string) {
        if (this.__cachedStoreSettings[siteId]) {
            return this.__cachedStoreSettings[siteId];
        }

        const db = getDb();
        this.__cachedStoreSettings[siteId] = await db.collection('store-settings').findOne({ siteId: String(siteId) });
        return this.__cachedStoreSettings[siteId];
    }

    async loadProducts(site: any, productIds: string[], trackerId: string, enquiryId: string) {
        const db = getDb();
        const products = await db.collection('products').find({ _id: { $in: (productIds || []).map(id => ObjectId.createFromHexString(id)) }, siteId: String(site._id) }).toArray();

        const hostname = findHostname(site);

        return products.map((p) => {
            const firstImageId = p.images?.[0];
            return {
                name: p.name,
                price: p.price,
                url: `https://${hostname}/products/${p.slug}?trk=${trackerId}&eq=${enquiryId}`,
                imageUrl: firstImageId ? getFileUrl(firstImageId, String(site._id)) : 'https://api.xpress.site/assets/images/placeholder-image.jpeg',
                hideProductPriceGlobally: p.hideProductPriceGlobally,
                disablePrice: p.disablePrice,
            }
        })
    }

    async process() {
        const db = getDb();

        for (const enquiry of this.enquiries) {
            console.log(enquiry);
            if (!enquiry?.postId) {
                continue;
            }

            try {
                const connectedAccount = await this.loadConnectedAccount(enquiry.connectedInstagramUserId);
                if (!connectedAccount) {
                    throw new Error(`Connected account with id ${enquiry.connectedInstagramUserId} not found or is inactive`);
                }

                const { siteId, _id: connectedAccountObjectId } = connectedAccount;
                
                const tracker = await findTracker(siteId, enquiry.connectedInstagramUserId, enquiry.postId);
                if (!tracker) {
                    throw new Error(`Tracker with id ${enquiry.postId} not found`);
                }

                if (shouldRespond(enquiry, tracker)) {
                    const site = await this.loadSite(siteId);
                    if (!site) {
                        throw new Error(`Site with id ${siteId} not found`);
                    }

                    const products = await this.loadProducts(site, tracker?.productIdsToLink, String(tracker._id), String(enquiry._id));
                    if (products.length === 0) {
                        throw new Error(`No products found for tracker with id ${enquiry.postId}`);
                    }

                    const currencySymbol = String(site?.meta?.currencySymbol || '').trim() || '₹';
                    const accessToken = connectedAccount?.data?.longLivedToken?.access_token;

                    try {
                        await identifyUsernameInStoryReply(enquiry, accessToken);
                    } catch (e) {
                        console.error(e);
                    }

                    await db.collection('instagram-post-trackers').updateOne({
                        _id: ObjectId.createFromHexString(String(tracker._id)),
                        siteId
                    }, {
                        $inc: {
                            linkRequests: 1
                        }
                    });

                    const storeSettings = await this.loadStoreSettings(siteId);
                    if (!storeSettings) {
                        throw new Error(`Store settings with id ${siteId} not found`);
                    }

                    switch (enquiry.type) {
                        case 'comment-on-post': {
                            const randomComment = await getRandomMessage(storeSettings, 'autoReplyComments');

                            await sendProducts(connectedAccount.instagramUserId, accessToken, products, enquiry.commentId, enquiry.fromInstagramUserId, currencySymbol);
                            await replyToComment(enquiry.commentId, randomComment, accessToken);
                            break;
                        }
                        case 'reply-to-story': {
                            const randomDm = await getRandomMessage(storeSettings, 'autoReplyDms');
                            await sendProducts(connectedAccount.instagramUserId, accessToken, products, undefined, enquiry.senderInstagramUserId, currencySymbol);
                            await sendDm(connectedAccount.instagramUserId, accessToken, randomDm, undefined, enquiry.senderInstagramUserId);
                            break;
                        }
                        default: {
                            throw new Error(`Unknown enquiry type: ${(enquiry as any)?.type}`);
                        }
                    }

                    await updateEnquiryProcessStatus([enquiry], 'completed');
                }
            } catch (e) {
                console.error(e);
                await updateEnquiryProcessStatus([enquiry], 'failed', e?.message || 'Unknown error');
            }
        }
    }
}

InstagramEnquiryQueue.onItem = async (item) => {
    const input = JSON.parse(item.content.payload);
    const enquiries = extractEnquiries(input?.webhookBody);
    await saveEnquiries(enquiries);

    const enquiryProcessor = new EnquiryProcessor(enquiries);
    await enquiryProcessor.process();
}

export default InstagramEnquiryQueue;