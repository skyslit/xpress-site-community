import { ObjectId } from "mongodb";
import { getDb } from "../db";

type CheckoutSettings = {
    enableWhatsappEnquiry: boolean,
    whatsappEnquiryButtonLabel: string,
    whatsappEnquiryMessagePrefix: string,
    product?: any
    storeSettings?: any
    whatsappHref?: string
    cartDisabled: boolean;
}

export async function getCheckoutSettings(siteId: string, productId: string, whatsappNumber: string, hostname: string, storeSettings?: any, product?: any) {
    const db = getDb();
    if (!storeSettings) {
        storeSettings = await db.collection('store-settings').findOne({ siteId });
    }

    if (!product) {
        product = await db.collection('products').findOne({ _id: ObjectId.createFromHexString(productId) });
    }

    let enableWhatsappEnquiry = false;
    if (storeSettings?.tradePolicies?.whatsappEnquiryEnabled === true || product?.whatsappEnquiryEnabled === true) {
        enableWhatsappEnquiry = true;
    }

    if (product?.whatsappEnquiryEnabled === false) {
        enableWhatsappEnquiry = false;
    }

    let cartDisabled = false;
    if (storeSettings?.tradePolicies?.disableCartGlobally === true || product?.disableCart === true) {
        cartDisabled = true;
    }

    if (product?.disableCart === false) {
        cartDisabled = false;
    }

    let checkoutSettings: CheckoutSettings = {
            enableWhatsappEnquiry,
        whatsappEnquiryButtonLabel: product?.whatsappEnquiryButtonLabel || storeSettings?.tradePolicies?.whatsappEnquiryButtonLabel || 'Enquire via Whatsapp',
        whatsappEnquiryMessagePrefix: product?.whatsappEnquiryMessagePrefix || storeSettings?.tradePolicies?.whatsappEnquiryMessagePrefix || 'Hello, I would like to know more about this product:',
        product,
        storeSettings,
        whatsappHref: '#',
        cartDisabled
    };

    if (!whatsappNumber) {
        checkoutSettings.enableWhatsappEnquiry = false;
    }

    if (checkoutSettings.enableWhatsappEnquiry) {
        checkoutSettings.whatsappHref = `https://wa.me/${whatsappNumber}?text=${`${encodeURIComponent(checkoutSettings.whatsappEnquiryMessagePrefix)} ${`https://${hostname}`}/products/${product?.slug}`}`;
    }

    return checkoutSettings;
}