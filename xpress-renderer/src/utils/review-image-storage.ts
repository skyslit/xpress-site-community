import { randomUUID } from 'crypto';
import { logCaught } from '../lib/story-log';
import sharp from 'sharp';
import { getMediaStorage, isLocalStorage } from '../lib/storage';

/** S3 needs a bucket name; the local store does not. */
function isMediaStorageConfigured(): boolean {
    return isLocalStorage('media') || Boolean(process.env.BUCKET_NAME);
}

const REVIEW_IMAGE_MEDIUM_WIDTH = 900;
const REVIEW_IMAGE_MIN_WIDTH = 320;
const REVIEW_IMAGE_TARGET_BYTES = 300 * 1024;

export type ProcessedReviewImage = {
    buffer: Buffer;
    contentType: string;
    width: number;
    height: number;
};

export type UploadedReviewImage = {
    fileId: string;
    path: string;
    width: number;
    height: number;
    bytes: number;
};

export function getReviewImageS3Key(siteId: string, fileId: string): string {
    return `reviews/${siteId}/${fileId}`;
}

async function prepareReviewImageInput(input: Buffer): Promise<Buffer> {
    return sharp(input).rotate().toBuffer();
}

export async function resizeReviewImageToMedium(input: Buffer): Promise<ProcessedReviewImage> {
    const prepared = await prepareReviewImageInput(input);
    const metadata = await sharp(prepared).metadata();
    const originalWidth = metadata.width ?? 0;

    if (!originalWidth) {
        throw new Error('Invalid image file');
    }

    const startingWidth = Math.min(originalWidth, REVIEW_IMAGE_MEDIUM_WIDTH);
    let currentWidth = startingWidth;
    let best = await sharp(prepared)
        .resize({ width: currentWidth, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 85, force: true })
        .toBuffer();

    if (best.length <= REVIEW_IMAGE_TARGET_BYTES) {
        const outMeta = await sharp(best).metadata();
        return {
            buffer: best,
            contentType: 'image/webp',
            width: outMeta.width ?? currentWidth,
            height: outMeta.height ?? 0,
        };
    }

    while (currentWidth > REVIEW_IMAGE_MIN_WIDTH) {
        currentWidth = Math.max(REVIEW_IMAGE_MIN_WIDTH, Math.round(currentWidth * 0.85));

        const attempt = await sharp(prepared)
            .resize({ width: currentWidth, fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 80, force: true })
            .toBuffer();

        best = attempt;
        if (attempt.length <= REVIEW_IMAGE_TARGET_BYTES) {
            break;
        }
    }

    if (best.length > REVIEW_IMAGE_TARGET_BYTES) {
        let lo = 40;
        let hi = 80;

        while (hi - lo > 5) {
            const mid = Math.round((lo + hi) / 2);
            const attempt = await sharp(prepared)
                .resize({ width: currentWidth, fit: 'inside', withoutEnlargement: true })
                .webp({ quality: mid, force: true })
                .toBuffer();

            if (attempt.length <= REVIEW_IMAGE_TARGET_BYTES) {
                best = attempt;
                lo = mid;
            } else {
                hi = mid;
            }
        }
    }

    const outMeta = await sharp(best).metadata();
    return {
        buffer: best,
        contentType: 'image/webp',
        width: outMeta.width ?? currentWidth,
        height: outMeta.height ?? 0,
    };
}

export async function uploadReviewImageToBucket(
    siteId: string,
    input: Buffer,
): Promise<UploadedReviewImage> {
    if (!isMediaStorageConfigured()) {
        throw new Error('Bucket name is not configured');
    }

    const fileId = randomUUID().replace(/-/g, '');
    const key = getReviewImageS3Key(siteId, fileId);
    const processed = await resizeReviewImageToMedium(input);

    await getMediaStorage().put(key, processed.buffer, {
        contentType: processed.contentType,
    });

    return {
        fileId,
        path: key,
        width: processed.width,
        height: processed.height,
        bytes: processed.buffer.length,
    };
}

export async function deleteReviewImageFromBucket(
    path: string,
): Promise<void> {
    if (!isMediaStorageConfigured() || !path) {
        return;
    }

    await getMediaStorage().delete(path);
}

export async function deleteReviewImagesFromBucket(
    paths: string[],
): Promise<void> {
    await Promise.all(paths.map(async (imagePath) => {
        try {
            await deleteReviewImageFromBucket(imagePath);
        } catch (error) {
            logCaught('Review image delete failed', error, { imagePath });
        }
    }));
}
