import sharp from 'sharp';
import convert from 'heic-convert';

async function ensureCompatible(buffer: any) {
    const isHeic =
        buffer[4] === 0x66 &&
        buffer[5] === 0x74 &&
        buffer[6] === 0x79 &&
        buffer[7] === 0x70;

    if (isHeic) {
        return await convert({ buffer, format: 'JPEG', quality: 1 });
    }
    return buffer;
}

const qualities = [
    {
        size: 'x1400',
        minHeightForResize: 1400,
        targetSizeBytes: 300 * 1024, // 300kb
        mode: 'color'
    },
    {
        size: 'x700',
        minHeightForResize: 700,
        targetSizeBytes: 150 * 1024, // 150kb,
        mode: 'color'
    },
    {
        size: 'x450',
        minHeightForResize: 450,
        targetSizeBytes: 75 * 1024, // 75kb,
        mode: 'color'
    },
    {
        size: 'x450_gs',
        minHeightForResize: 450,
        targetSizeBytes: 10 * 1024, // 10kb,
        mode: 'black_and_white'
    }
];

export type MinifySize = 'x1400' | 'x700' | 'x450' | 'x450_gs';

async function prepareMinifyInput(input: Buffer): Promise<Buffer> {
    console.log('Initializing minify, standardising HEIC to JPEG');
    input = await ensureCompatible(input);
    return await sharp(input).rotate().toBuffer();
}

async function minifyPrepared(input: Buffer, size: MinifySize): Promise<Buffer> {
    const quality = qualities.find((q) => q.size === size);
    if (!quality) {
        throw new Error(`Invalid size: ${size}`);
    }

    const MIN_HEIGHT_FOR_RESIZE = quality.minHeightForResize;
    const TARGET_SIZE_BYTES = quality.targetSizeBytes;
    const MODE = quality.mode;

    if (MODE === 'black_and_white') {
        input = await sharp(input).grayscale().toBuffer();
    }

    const metadata = await sharp(input).metadata();
    const originalHeight = metadata.height ?? 0;

    console.log(
        `Input: ${(input.length / 1024).toFixed(0)}KB, ${metadata.width}x${originalHeight}`
    );

    // Try full quality at original dimensions first
    let output = await sharp(input)
        .webp({ quality: 100, force: true })
        .toBuffer();

    if (output.length <= TARGET_SIZE_BYTES) {
        console.log('Already under target at full quality, returning.');
        return output;
    }

    // Phase 1: Binary search for optimal height (quality stays at 100)
    if (originalHeight >= MIN_HEIGHT_FOR_RESIZE) {
        console.log('Searching for optimal height...');

        let lo = MIN_HEIGHT_FOR_RESIZE;
        let hi = originalHeight;
        let bestBuffer = output;
        let bestHeight = originalHeight;

        // Check if min height fits under target
        const minAttempt = await sharp(input)
            .resize({ height: lo, fit: 'inside' })
            .webp({ quality: 100, force: true })
            .toBuffer();

        if (minAttempt.length > TARGET_SIZE_BYTES) {
            // Even min height is too large, use it and move to quality reduction
            console.log('Min height still exceeds target, moving to quality reduction.');
            input = await sharp(input)
                .resize({ height: MIN_HEIGHT_FOR_RESIZE, fit: 'inside' })
                .toBuffer();
        } else {
            // Binary search between min and original height
            bestBuffer = minAttempt;
            bestHeight = lo;

            while (hi - lo > 50) {
                const mid = Math.round((lo + hi) / 2);
                const attempt = await sharp(input)
                    .resize({ height: mid, fit: 'inside' })
                    .webp({ quality: 100, force: true })
                    .toBuffer();

                console.log(
                    `Height ${mid}: ${(attempt.length / 1024).toFixed(0)}KB`
                );

                if (attempt.length <= TARGET_SIZE_BYTES) {
                    bestBuffer = attempt;
                    bestHeight = mid;
                    lo = mid;
                } else {
                    hi = mid;
                }
            }

            console.log(
                `Optimal height: ${bestHeight}, size: ${(bestBuffer.length / 1024).toFixed(0)}KB`
            );
            return bestBuffer;
        }
    }

    // Phase 2: Binary search for optimal quality
    console.log('Searching for optimal quality...');

    let lo = 1;
    let hi = 100;
    let bestBuffer = output;

    // Check if minimum quality fits
    const minQuality = await sharp(input)
        .webp({ quality: 1, force: true })
        .toBuffer();

    if (minQuality.length > TARGET_SIZE_BYTES) {
        console.log(
            `Cannot reach target even at quality 1 (${(minQuality.length / 1024).toFixed(0)}KB). Returning best effort.`
        );
        return minQuality;
    }

    bestBuffer = minQuality;

    while (hi - lo > 2) {
        const mid = Math.round((lo + hi) / 2);
        const attempt = await sharp(input)
            .webp({ quality: mid, force: true })
            .toBuffer();

        console.log(`Quality ${mid}: ${(attempt.length / 1024).toFixed(0)}KB`);

        if (attempt.length <= TARGET_SIZE_BYTES) {
            bestBuffer = attempt;
            lo = mid;
        } else {
            hi = mid;
        }
    }

    console.log(
        `Optimal quality: ${lo}, size: ${(bestBuffer.length / 1024).toFixed(0)}KB`
    );
    return bestBuffer;
}

export async function minify(
    input: Buffer,
    size: MinifySize = 'x1400'
): Promise<Buffer> {
    const prepared = await prepareMinifyInput(input);
    return minifyPrepared(prepared, size);
}

export async function minifyToMultipleSizes(input: Buffer): Promise<{ x1400: Buffer, x700: Buffer, x450: Buffer, x450_gs: Buffer }> {
    const prepared = await prepareMinifyInput(input);

    let x1400 = await minifyPrepared(prepared, 'x1400');
    
    await new Promise(resolve => setTimeout(resolve, 100));

    let x700 = await minifyPrepared(x1400, 'x700');

    await new Promise(resolve => setTimeout(resolve, 100));

    let x450 = await minifyPrepared(x700, 'x450');

    await new Promise(resolve => setTimeout(resolve, 100));

    let x450_gs = await minifyPrepared(x450, 'x450_gs');

    return {
        x1400, x700, x450, x450_gs
    };
}