import { getPublicAssetBaseUrl } from '../lib/storage/config';

/**
 * Public base for media URLs in storefront pages. In local storage mode with no
 * PUBLIC_ASSET_BASE_URL this is the relative `/cdn`, served by this renderer,
 * so pages work on whatever host they are opened at.
 */
export const getRendererAssetBaseUrl = (): string => getPublicAssetBaseUrl('/cdn');

export const getAssetUrl = (siteId: string, assetId: string) => {
    const isDefault = String(assetId).startsWith('defl-');
    if (isDefault === true) {
        siteId = 'default-images';
        assetId = assetId.replace('defl-', '');
    }

    return `${getRendererAssetBaseUrl()}/${siteId}/${assetId}`;
};
