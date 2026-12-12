import { Request, Response, Router } from 'express';
import { getRequestSource } from '../utils/get-request-source';
import { z, ZodError } from 'zod';
import { getSiteFromHost } from '../repo';
import { getDb } from '../db';
import { xpressSecurity } from '@skyslit/xpress-defense';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import { ObjectId } from 'mongodb';
import {
    deleteReviewImagesFromBucket,
    deleteReviewImageFromBucket,
    uploadReviewImageToBucket,
} from '../utils/review-image-storage';
import { getReviewSettings } from '../utils/get-review-settings';
import { sendPushNotificationsToSiteUsers } from '../lib/site-owner-email';
import { logCaught, logInfo } from '../lib/story-log';

const UPLOAD_PATH = path.join(process.cwd(), 'uploads');
const MAX_REVIEW_IMAGES = 3;
const MAX_REVIEW_IMAGE_BYTES = 10 * 1024 * 1024;

const router = Router();

const upload = multer({
    dest: UPLOAD_PATH,
    limits: {
        fileSize: MAX_REVIEW_IMAGE_BYTES,
        files: MAX_REVIEW_IMAGES,
    },
    fileFilter: (_req, file, cb) => {
        if (!file.mimetype.startsWith('image/')) {
            cb(new Error('Only image uploads are allowed'));
            return;
        }
        cb(null, true);
    },
});

type Review = {
    siteId: string;
    productId: string;
    rating: number;
    media: Array<{ path: string }>;
    title: string;
    review: string;
    fullName: string;
    email: string;
    createdAt?: Date;
    updatedAt?: Date;
    status: 'private' | 'pending' | 'public';
    emailVerified: boolean,
    productName: string
    productDescription: string
};

const schema = z.object({
    productId: z.string(),
    rating: z.coerce.number().int().min(1).max(5),
    title: z.string().nonempty(),
    review: z.string(),
    fullName: z.string(),
    email: z.string(),
    otp: z.string(),
    token: z.string(),
});

const identitySchema = z.object({
    email: z.string(),
    otp: z.string(),
    token: z.string(),
});

const updateReviewSchema = identitySchema.extend({
    fullName: z.string().nonempty(),
    rating: z.coerce.number().int().min(1).max(5),
    title: z.string().nonempty(),
    review: z.string(),
});

const removePhotoSchema = identitySchema.extend({
    photoPath: z.string().nonempty(),
});

async function verifyReviewIdentity(email: string, otp: string, token: string): Promise<string> {
    const normalizedEmail = xpressSecurity.utils.normalizeEmail(email);
    const { success, verified, message } = await xpressSecurity.identity.verifyIdentity(
        normalizedEmail,
        otp,
        token,
        true,
    );

    if (!(success && verified)) {
        throw new Error(message || 'Invalid OTP');
    }

    return String(normalizedEmail.email);
}

function parseReviewObjectId(reviewId: string): ObjectId {
    if (!ObjectId.isValid(reviewId)) {
        throw new Error('Invalid review ID');
    }

    return ObjectId.createFromHexString(reviewId);
}

async function findOwnedReview(siteId: string, reviewId: string, email: string) {
    const db = getDb();
    const review = await db.collection('product_reviews').findOne({
        _id: parseReviewObjectId(reviewId),
        siteId,
        email,
    });

    if (!review) {
        throw new Error('Review not found');
    }

    return review;
}

async function getProductNameMap(siteId: string, productIds: string[]): Promise<Map<string, string>> {
    const uniqueProductIds = [...new Set(productIds.filter((id) => ObjectId.isValid(id)))];
    if (uniqueProductIds.length === 0) {
        return new Map();
    }

    const products = await getDb().collection('products').find({
        siteId,
        _id: { $in: uniqueProductIds.map((id) => ObjectId.createFromHexString(id)) },
    }, {
        projection: { title: 1, name: 1 },
    }).toArray();

    return new Map(products.map((product) => [
        product._id.toString(),
        product.title || product.name || 'Product',
    ]));
}

function serializeManagedReview(review: any, productNameMap: Map<string, string>) {
    const { email, ...rest } = review;
    return {
        id: review._id.toString(),
        productId: review.productId,
        productName: productNameMap.get(String(review.productId)) || 'Product',
        rating: review.rating,
        title: review.title,
        review: review.review,
        fullName: review.fullName,
        createdAt: review.createdAt,
        updatedAt: review.updatedAt,
        media: Array.isArray(review.media) ? review.media : [],
    };
}

async function cleanupUploadedFiles(files: Express.Multer.File[] = []): Promise<void> {
    await Promise.all(files.map(async (file) => {
        if (!file?.path) {
            return;
        }
        try {
            await fs.unlink(file.path);
        } catch (error) {
            logCaught('Review upload cleanup failed', error, undefined, { level: 'warn' });
        }
    }));
}

router.post('/get-otp', async (req, res) => {
    try {
        const { host } = getRequestSource(req);

        const site: any = await getSiteFromHost(host);
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }

        const { email, previousToken } = req.body;
        const siteId = site._id.toString();
        logInfo('Sending review code', undefined, { siteId });
        const { otp, token } = await xpressSecurity.identity.initiateIdentityVerification(email.trim(), '35m', previousToken);

        await xpressSecurity.communication.sendEmail({
            to: [email.trim()],
            body: {
                html: await xpressSecurity.communication.renderTemplateFile(path.join(process.cwd(), 'templates', 'email-templates', 'review-otp.html'), { otp, businessName: site?.title }),
                text: await xpressSecurity.communication.renderTemplateFile(path.join(process.cwd(), 'templates', 'email-templates', 'review-otp.txt'), { otp, businessName: site?.title }),
            },
            subject: `${otp} is your OTP for ${site?.title}`,
            purpose: 'review-otp'
        });

        logInfo('Review code sent', undefined, { siteId });
        return res.status(200).json({ token });
    } catch (e) {
        logCaught('Review code failed', e, undefined, { level: e instanceof ZodError ? 'warn' : 'error' });
        return res.status(400).json({ message: e?.message || 'Unknown error' });
    }
});

router.post('/', upload.array('images', MAX_REVIEW_IMAGES), async (req: Request, res: Response) => {
    const uploadedFiles = Array.isArray(req.files) ? req.files as Express.Multer.File[] : [];

    try {
        const { host } = getRequestSource(req);

        const site = await getSiteFromHost(host);
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }

        if (uploadedFiles.length > MAX_REVIEW_IMAGES) {
            return res.status(400).json({ error: `You can upload up to ${MAX_REVIEW_IMAGES} images.` });
        }

        const db = getDb();
        const siteId = site._id.toString();

        const { productId, rating, title, review, fullName, email, otp, token } = schema.parse(req.body);

        const normalizedEmail = xpressSecurity.utils.normalizeEmail(email);
        const { success, verified, message } = await xpressSecurity.identity.verifyIdentity(normalizedEmail, otp, token);

        if (!(success && verified)) {
            logInfo('Review code rejected', { productId }, { siteId });
            return res.status(400).json({ error: message || 'Invalid OTP' });
        }

        const media: Array<{ path: string }> = [];

        const reviewSettings = await getReviewSettings(siteId, productId);

        if (reviewSettings.disableProductReview === true) {
            return res.status(400).json({ error: 'Product review is disabled' });
        }

        if (reviewSettings.disablePublicReviewSubmissions === true) {
            return res.status(400).json({ error: 'Public review submissions are disabled' });
        }

        for (const file of uploadedFiles) {
            const fileBuffer = await fs.readFile(file.path);
            const uploaded = await uploadReviewImageToBucket(siteId, fileBuffer);
            media.push({ path: uploaded.path });
        }

        const now = new Date();

        const payloadToInsert: Review = {
            siteId,
            productId,
            rating: Math.ceil(rating),
            title,
            review,
            media,
            fullName,
            email: String(normalizedEmail.email),
            createdAt: now,
            updatedAt: now,
            status: reviewSettings.requireManualApprovalForPublicReviewSubmissions === true ? 'pending' : 'public',
            emailVerified: true,
            productName: reviewSettings.product?.name,
            productDescription: reviewSettings.product?.description
        };

        logInfo('Creating review', { productId }, { siteId });
        const insertedReview = await db.collection('product_reviews').insertOne(payloadToInsert);
        logInfo('Review created', { productId, reviewId: String(insertedReview.insertedId), status: payloadToInsert.status }, { siteId });

        await db.collection('product_avg_reviews').updateOne({
            siteId,
            productId
        }, {
            $set: {
                needRecalculation: true
            }
        }, { upsert: true });

        try {
            const data = { businessName: site?.title, customerName: fullName, productName: payloadToInsert.productName }
            await xpressSecurity.communication.sendEmail({
                to: [email.trim()],
                body: {
                    html: await xpressSecurity.communication.renderTemplateFile(path.join(process.cwd(), 'templates', 'email-templates', 'review-thank-you-note.html'), data),
                    text: await xpressSecurity.communication.renderTemplateFile(path.join(process.cwd(), 'templates', 'email-templates', 'review-thank-you-note.txt'), data),
                },
                subject: `${site?.title} - Thank you for your feedback`,
                siteId: siteId,
                enforceReplyTo: true
            });
        } catch (e) {
            logCaught('Review thank you failed', e, { productId }, { siteId });
        }

        try {
            const createdUser = await db.collection('users').findOne({ _id: ObjectId.createFromHexString(site?.createdBy) });
            if (createdUser) {
                let nextActionTxt = '';
                let subject = `${site?.title} - Alert: New product review received`

                if (reviewSettings.requireManualApprovalForPublicReviewSubmissions === true) {
                    nextActionTxt = 'Action Required: Currently the review is hidden from public view. Please review and approve the review to make it public.';
                    subject = `${site?.title} - Alert: Review and approve the customer feedback`;
                } else {
                    nextActionTxt = 'No action required. The review has been automatically published and everyone can see it.';
                    subject = `${site?.title} - Info: You have received a new product review`;
                }

                const data = { businessName: site?.title, productName: payloadToInsert.productName, customerName: fullName, customerEmail: String(normalizedEmail.email), rating: payloadToInsert.rating, reviewTitle: payloadToInsert.title, reviewComment: payloadToInsert.review, nextActionTxt }
                await xpressSecurity.communication.sendEmail({
                    to: [createdUser.email],
                    body: {
                        html: await xpressSecurity.communication.renderTemplateFile(path.join(process.cwd(), 'templates', 'email-templates', 'review-notification.html'), data),
                        text: await xpressSecurity.communication.renderTemplateFile(path.join(process.cwd(), 'templates', 'email-templates', 'review-notification.txt'), data),
                    },
                    subject,
                    purpose: 'review-notification'
                });

                await sendPushNotificationsToSiteUsers(
                    site as any,
                    {
                        siteId,
                        body: `${fullName} has rated ${payloadToInsert.productName} with ${payloadToInsert.rating} stars and written a review: ${payloadToInsert.title} - ${payloadToInsert.review}`,
                        ticketType: 'review_notification',
                        title: 'New product review received',
                        sound: 'default',
                        channelId: 'general-notification-channel',
                        productId,
                        productName: payloadToInsert.productName,
                    }
                );
            }
        } catch (e) {
            logCaught('Review notification failed', e, { productId }, { siteId });
        }

        res.status(200).json(payloadToInsert);
    } catch (error) {
        logCaught('Submit review failed', error, { productId: req.body?.productId }, { level: error instanceof ZodError ? 'warn' : 'error' });
        return res.status(400).json({ error: Array.isArray(error) ? error.map((e) => e.message).join(', ') : error?.message || 'Unknown error' });
    } finally {
        await cleanupUploadedFiles(uploadedFiles);
    }
});

router.post('/manage/list', async (req: Request, res: Response) => {
    try {
        const { host } = getRequestSource(req);
        const site = await getSiteFromHost(host);
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }

        const { email, otp, token } = identitySchema.parse(req.body);
        const normalizedEmail = await verifyReviewIdentity(email, otp, token);
        const siteId = site._id.toString();

        const reviews = await getDb().collection('product_reviews').find({
            siteId,
            email: normalizedEmail,
        }, {
            sort: { createdAt: -1 },
        }).toArray();

        const productNameMap = await getProductNameMap(siteId, reviews.map((review) => String(review.productId)));

        return res.status(200).json({
            reviews: reviews.map((review) => serializeManagedReview(review, productNameMap)),
        });
    } catch (error) {
        logCaught('Review list failed', error, undefined, { level: error instanceof ZodError ? 'warn' : 'error' });
        return res.status(400).json({ error: Array.isArray(error) ? error.map((e) => e.message).join(', ') : error?.message || 'Unknown error' });
    }
});

router.patch('/manage/:reviewId', async (req: Request, res: Response) => {
    try {
        const { host } = getRequestSource(req);
        const site = await getSiteFromHost(host);
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }

        const siteId = site._id.toString();
        const reviewId = String(req.params.reviewId || '');
        const { email, otp, token, fullName, rating, title, review } = updateReviewSchema.parse(req.body);
        const normalizedEmail = await verifyReviewIdentity(email, otp, token);

        const reviewObj = await findOwnedReview(siteId, reviewId, normalizedEmail);

        const reviewSettings = await getReviewSettings(siteId, reviewObj.productId);

        const now = new Date();
        logInfo('Updating review', { siteId, reviewId, productId: String(reviewObj.productId) }, { siteId });
        const result = await getDb().collection('product_reviews').findOneAndUpdate(
            {
                _id: parseReviewObjectId(reviewId),
                siteId,
                email: normalizedEmail,
            },
            {
                $set: {
                    fullName,
                    rating: Math.ceil(rating),
                    title,
                    review,
                    updatedAt: now,
                    status: reviewSettings.requireManualApprovalForPublicReviewSubmissions === true ? 'pending' : 'public',
                },
            },
            { returnDocument: 'after' },
        );

        if (!result) {
            return res.status(404).json({ error: 'Review not found' });
        }

        logInfo('Review updated', { siteId, reviewId, productId: String(reviewObj.productId) }, { siteId });
        try {
            const db = getDb();
            const createdUser = await db.collection('users').findOne({ _id: ObjectId.createFromHexString(site?.createdBy) });
            if (createdUser) {
                let nextActionTxt = '';
                let subject = `${site?.title} - Alert: Customer updated the review. Please review and approve it to make it public.`;

                if (reviewSettings.requireManualApprovalForPublicReviewSubmissions === true) {
                    nextActionTxt = 'Action Required: Currently the updated review is hidden from public view. Please review and approve the review to make it public.';
                    subject = `${site?.title} - Alert: Review and approve the updated customer feedback`;
                } else {
                    nextActionTxt = 'No action required. The review has been automatically published and everyone can see it.';
                    subject = `${site?.title} - Info: Customer updated the review.`;
                }

                const data = { businessName: site?.title, productName: reviewObj.productName, customerName: fullName, customerEmail: String(reviewObj.email), rating: rating, reviewTitle: title, reviewComment: review, nextActionTxt }
                await xpressSecurity.communication.sendEmail({
                    to: [createdUser.email],
                    body: {
                        html: await xpressSecurity.communication.renderTemplateFile(path.join(process.cwd(), 'templates', 'email-templates', 'review-notification.html'), data),
                        text: await xpressSecurity.communication.renderTemplateFile(path.join(process.cwd(), 'templates', 'email-templates', 'review-notification.txt'), data),
                    },
                    subject
                });

                await sendPushNotificationsToSiteUsers(
                    site as any,
                    {
                        siteId,
                        body: `${fullName} has updated a review for ${reviewObj.productName} with ${rating} stars and written a review: ${title} - ${review}`,
                        ticketType: 'review_notification',
                        title: `Customer updated a review for ${reviewObj.productName}`,
                        sound: 'default',
                        channelId: 'general-notification-channel',
                        productId: String(reviewObj.productId),
                        productName: reviewObj.productName,
                    }
                );
            }
        } catch (e) {
            logCaught('Review notification failed', e, { reviewId: req.params.reviewId }, { siteId });
        }

        const productNameMap = await getProductNameMap(siteId, [String(result.productId)]);

        return res.status(200).json({
            review: serializeManagedReview(result, productNameMap),
        });
    } catch (error) {
        logCaught('Update review failed', error, { reviewId: req.params.reviewId }, { level: error instanceof ZodError ? 'warn' : 'error' });
        return res.status(400).json({ error: Array.isArray(error) ? error.map((e) => e.message).join(', ') : error?.message || 'Unknown error' });
    }
});

router.delete('/manage/:reviewId', async (req: Request, res: Response) => {
    try {
        const { host } = getRequestSource(req);
        const site = await getSiteFromHost(host);
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }

        const siteId = site._id.toString();
        const reviewId = String(req.params.reviewId || '');
        const { email, otp, token } = identitySchema.parse(req.body);
        const normalizedEmail = await verifyReviewIdentity(email, otp, token);

        const review = await findOwnedReview(siteId, reviewId, normalizedEmail);
        const mediaPaths = Array.isArray(review.media)
            ? review.media.map((item: { path?: string }) => item?.path).filter((item: string | undefined): item is string => Boolean(item))
            : [];

        logInfo('Deleting review', { siteId, reviewId, productId: String(review.productId) }, { siteId });
        await getDb().collection('product_reviews').deleteOne({
            _id: parseReviewObjectId(reviewId),
            siteId,
            email: normalizedEmail,
        });

        await deleteReviewImagesFromBucket(mediaPaths);

        logInfo('Review deleted', { siteId, reviewId, productId: String(review.productId) }, { siteId });
        return res.status(200).json({ success: true });
    } catch (error) {
        logCaught('Delete review failed', error, { reviewId: req.params.reviewId }, { level: error instanceof ZodError ? 'warn' : 'error' });
        return res.status(400).json({ error: Array.isArray(error) ? error.map((e) => e.message).join(', ') : error?.message || 'Unknown error' });
    }
});

router.post('/manage/:reviewId/photos', upload.single('image'), async (req: Request, res: Response) => {
    const uploadedFile = req.file;

    try {
        const { host } = getRequestSource(req);
        const site = await getSiteFromHost(host);
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }

        if (!uploadedFile) {
            return res.status(400).json({ error: 'Image file is required.' });
        }

        const siteId = site._id.toString();
        const reviewId = String(req.params.reviewId || '');
        const { email, otp, token } = identitySchema.parse(req.body);
        const normalizedEmail = await verifyReviewIdentity(email, otp, token);

        const review = await findOwnedReview(siteId, reviewId, normalizedEmail);
        const currentMedia = Array.isArray(review.media) ? review.media : [];

        if (currentMedia.length >= MAX_REVIEW_IMAGES) {
            return res.status(400).json({ error: `You can upload up to ${MAX_REVIEW_IMAGES} images.` });
        }

        const fileBuffer = await fs.readFile(uploadedFile.path);
        logInfo('Adding review photo', { siteId, reviewId, productId: String(review.productId) }, { siteId });
        const uploaded = await uploadReviewImageToBucket(siteId, fileBuffer);
        const now = new Date();
        const updatedMedia = [...currentMedia, { path: uploaded.path }];

        const reviewSettings = await getReviewSettings(siteId, review.productId);

        const result = await getDb().collection('product_reviews').findOneAndUpdate(
            {
                _id: parseReviewObjectId(reviewId),
                siteId,
                email: normalizedEmail,
            },
            {
                $set: {
                    media: updatedMedia,
                    updatedAt: now,
                    status: reviewSettings.requireManualApprovalForPublicReviewSubmissions === true ? 'pending' : 'public',
                },
            },
            { returnDocument: 'after' },
        );

        if (!result) {
            await deleteReviewImageFromBucket(uploaded.path);
            return res.status(404).json({ error: 'Review not found' });
        }

        logInfo('Review photo added', { siteId, reviewId, productId: String(review.productId) }, { siteId });
        const productNameMap = await getProductNameMap(siteId, [String(result.productId)]);

        try {
            const db = getDb();
            const createdUser = await db.collection('users').findOne({ _id: ObjectId.createFromHexString(site?.createdBy) });
            if (createdUser) {
                let nextActionTxt = '';
                let subject = `${site?.title} - Alert: Review and approve the updated customer feedback`;

                if (reviewSettings.requireManualApprovalForPublicReviewSubmissions === true) {
                    nextActionTxt = 'Action Required: Currently the updated review is hidden from public view. Please review and approve the review to make it public.';
                    subject = `${site?.title} - Alert: Review and approve the updated customer photo.`;
                } else {
                    nextActionTxt = 'No action required. The review has been automatically published and everyone can see it.';
                    subject = `${site?.title} - Info: Customer updated the review photo.`;
                }

                const data = { businessName: site?.title, productName: review.productName, customerName: review.fullName, customerEmail: String(review.email), rating: review.rating, reviewTitle: review.title, reviewComment: review.review, nextActionTxt }
                await xpressSecurity.communication.sendEmail({
                    to: [createdUser.email],
                    body: {
                        html: await xpressSecurity.communication.renderTemplateFile(path.join(process.cwd(), 'templates', 'email-templates', 'review-notification.html'), data),
                        text: await xpressSecurity.communication.renderTemplateFile(path.join(process.cwd(), 'templates', 'email-templates', 'review-notification.txt'), data),
                    },
                    subject,
                    purpose: 'review-notification'
                });

                await sendPushNotificationsToSiteUsers(
                    site as any,
                    {
                        siteId,
                        body: `${review.fullName} has updated a review photo for ${review.productName}`,
                        ticketType: 'review_notification',
                        title: `Customer updated a review photo for ${review.productName}`,
                        sound: 'default',
                        channelId: 'general-notification-channel',
                        productId: String(review.productId),
                        productName: review.productName,
                    }
                );
            }
        } catch (e) {
            logCaught('Review notification failed', e, { reviewId: req.params.reviewId }, { siteId });
        }

        return res.status(200).json({
            review: serializeManagedReview(result, productNameMap),
        });
    } catch (error) {
        logCaught('Review photo failed', error, { reviewId: req.params.reviewId }, { level: error instanceof ZodError ? 'warn' : 'error' });
        return res.status(400).json({ error: Array.isArray(error) ? error.map((e) => e.message).join(', ') : error?.message || 'Unknown error' });
    } finally {
        await cleanupUploadedFiles(uploadedFile ? [uploadedFile] : []);
    }
});

router.delete('/manage/:reviewId/photos', async (req: Request, res: Response) => {
    try {
        const { host } = getRequestSource(req);
        const site = await getSiteFromHost(host);
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }

        const siteId = site._id.toString();
        const reviewId = String(req.params.reviewId || '');
        const { email, otp, token, photoPath } = removePhotoSchema.parse(req.body);
        const normalizedEmail = await verifyReviewIdentity(email, otp, token);

        const review = await findOwnedReview(siteId, reviewId, normalizedEmail);
        const currentMedia = Array.isArray(review.media) ? review.media : [];
        const photoExists = currentMedia.some((item: { path?: string }) => item?.path === photoPath);

        if (!photoExists) {
            return res.status(404).json({ error: 'Photo not found on this review.' });
        }

        const now = new Date();
        const updatedMedia = currentMedia.filter((item: { path?: string }) => item?.path !== photoPath);

        logInfo('Removing review photo', { siteId, reviewId, productId: String(review.productId) }, { siteId });
        const result = await getDb().collection('product_reviews').findOneAndUpdate(
            {
                _id: parseReviewObjectId(reviewId),
                siteId,
                email: normalizedEmail,
            },
            {
                $set: {
                    media: updatedMedia,
                    updatedAt: now,
                },
            },
            { returnDocument: 'after' },
        );

        if (!result) {
            return res.status(404).json({ error: 'Review not found' });
        }

        await deleteReviewImageFromBucket(photoPath);

        logInfo('Review photo removed', { siteId, reviewId, productId: String(review.productId) }, { siteId });
        const productNameMap = await getProductNameMap(siteId, [String(result.productId)]);

        return res.status(200).json({
            review: serializeManagedReview(result, productNameMap),
        });
    } catch (error) {
        logCaught('Review photo delete failed', error, { reviewId: req.params.reviewId }, { level: error instanceof ZodError ? 'warn' : 'error' });
        return res.status(400).json({ error: Array.isArray(error) ? error.map((e) => e.message).join(', ') : error?.message || 'Unknown error' });
    }
});

router.get('/', async (req: Request, res: Response) => {
    try {
        const { host } = getRequestSource(req);

        const site = await getSiteFromHost(host);
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }

        const productId = req.query.productId as string;
        if (!productId) {
            return res.status(400).json({ error: 'Product ID is required' });
        }

        const page = parseInt((req.query.page as string) || '1');
        const limit = parseInt((req.query.limit as string) || '10');
        const ratingParam = req.query.rating as string | undefined;

        const filter: {
            siteId: string;
            productId: string;
            status: 'public';
            rating?: number;
        } = { siteId: site._id.toString(), productId, status: 'public' };

        if (ratingParam) {
            const rating = parseInt(ratingParam, 10);
            if (rating >= 1 && rating <= 5) {
                filter.rating = rating;
            }
        }
        const collection = getDb().collection('product_reviews');

        const totalCount = await collection.countDocuments(filter);
        const totalPages = Math.ceil(totalCount / limit);
        const safePage = Math.max(1, page);
        const skip = (safePage - 1) * limit;

        const reviews = await collection.find(filter, {
            sort: { createdAt: -1 },
            skip,
            limit,
        }).toArray();

        // Strip email addresses from the reviews before sending in response
        const sanitizedReviews = reviews.map(review => {
            if (review.email) {
                // Remove email property if present
                const { email, ...rest } = review;
                return rest;
            }
            return review;
        });
        // Use sanitizedReviews in the response below

        return res.status(200).json({
            reviews: sanitizedReviews,
            pagination: {
                currentPage: safePage,
                totalPages,
                totalCount,
                hasNext: safePage < totalPages,
                hasPrev: safePage > 1,
            },
        });
    }
    catch (error) {
        logCaught('Review list failed', error, { productId: req.query.productId }, { level: error instanceof ZodError ? 'warn' : 'error' });
        return res.status(400).json({ error: Array.isArray(error) ? error.map((e) => e.message).join(', ') : error?.message || 'Unknown error' });
    }
});

export default router;
