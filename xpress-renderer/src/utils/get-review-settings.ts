import { ObjectId } from "mongodb";
import { getDb } from "../db";

type ReviewSettings = {
    disableProductReview: boolean,
    disablePublicReviewSubmissions: boolean,
    requireManualApprovalForPublicReviewSubmissions: boolean,
    hideReviewDate: boolean,
    product?: any
    storeSettings?: any
}

export async function getReviewSettings(siteId: string, productId: string, storeSettings?: any, product?: any) {
    const db = getDb();
    if (!storeSettings) {
        storeSettings = await db.collection('store-settings').findOne({ siteId });
    }

    if (!product) {
        product = await db.collection('products').findOne({ _id: ObjectId.createFromHexString(productId) });
    }

    let reviewSettings: ReviewSettings = {
        disableProductReview: storeSettings?.tradePolicies?.disableProductReview === true || product?.disableProductReview === true,
        disablePublicReviewSubmissions: storeSettings?.tradePolicies?.disablePublicReviewSubmissions === true || product?.disablePublicReviewSubmissions === true,
        requireManualApprovalForPublicReviewSubmissions: storeSettings?.tradePolicies?.requireManualApprovalForPublicReviewSubmissions === true || product?.requireManualApprovalForPublicReviewSubmissions === true,
        hideReviewDate: storeSettings?.tradePolicies?.hideReviewDate === true,
        product,
        storeSettings,
    };

    return reviewSettings;
}