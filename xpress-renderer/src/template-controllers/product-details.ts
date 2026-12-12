import { ContextData } from "../renderer";
import { PageController } from "./page";
import * as productRepository from '../repositories/product-repository';
import * as productVariantRepository from '../repositories/product-variant-repository';
import * as categoryRepository from '../repositories/category-repository';
import { getDb } from "../db";
import { ObjectId } from "mongodb";
import { buildProductSchema } from "../renderer-utils/seo/schema-utils";
import { ensureSplideCoreAssets, hasSplideAssetType } from "../block-controllers/splide-assets";
import { getReviewSettings } from "../utils/get-review-settings";
import { getCheckoutSettings } from "../utils/get-checkout-settings";
import { getProductHighlights } from "../utils/get-product-highlights";
import { getExpectedDelivery } from "../utils/get-expected-delivery";
import { loadComboOffersForProduct } from "../utils/combo-offers";
import { logCaught } from "../lib/story-log";
import { getStoreCountry } from "../lib/store-currency";
import * as deliverySettingsRepository from "../repositories/delivery-settings-repository";

const PRODUCT_IMAGE_SPLIDE_STYLES = `
<style>
    .product-image-splide,
    .product-image-splide .splide__track,
    .product-image-splide .splide__list,
    .product-image-splide .splide__slide {
        height: 100%;
    }
    .product-image-splide .splide__slide img,
    .product-image-splide .splide__slide video {
        user-select: none;
        -webkit-user-drag: none;
    }
    .product-image-splide .splide__slide video {
        width: 100%;
        height: 100%;
    }
    .product-image-splide .splide__sr {
        display: none;
    }
</style>
`.trim();

const PRODUCT_IMAGE_SPLIDE_INIT_SCRIPT = `
<script>
(function () {
    function setActiveProductThumbnail(index) {
        document.querySelectorAll('.thumbnail[data-image-index]').forEach(function (thumb) {
            var thumbIndex = parseInt(thumb.getAttribute('data-image-index') || '0', 10);
            var isActive = thumbIndex === index;
            thumb.classList.toggle('active', isActive);
            thumb.classList.toggle('border-black', isActive);
            thumb.classList.toggle('border-gray-200', !isActive);
        });
    }

    function setProductZoomHintVisible(index) {
        var wrap = document.querySelector('[data-product-main-image-wrap]');
        var hint = document.querySelector('[data-product-image-zoom-hint]');
        var share = wrap ? wrap.querySelector('[data-share-product]') : null;
        var thumb = document.querySelector('.thumbnail[data-image-index="' + index + '"]');
        var mediaKind = thumb ? thumb.getAttribute('data-media-kind') : null;
        var isVideo = mediaKind === 'video' || mediaKind === 'youtube';
        var isYoutube = mediaKind === 'youtube';
        if (hint) hint.classList.toggle('hidden', isVideo);
        // Hide share on YouTube slides so it does not cover player settings controls.
        if (share) share.classList.toggle('hidden', isYoutube);
        if (wrap) wrap.classList.toggle('is-video-slide', isVideo);
    }

    function initProductImageSplides() {
        if (typeof Splide === 'undefined') return;

        document.querySelectorAll('[data-product-image-splide]').forEach(function (root) {
            if (root.dataset.splideMounted === 'true') return;

            var slideCount = parseInt(root.getAttribute('data-slides-count') || '1', 10);
            var multi = slideCount > 1;

            var splide = new Splide(root, {
                type: 'slide',
                rewind: multi,
                pagination: false,
                arrows: false,
                drag: multi,
                speed: 400,
                easing: 'cubic-bezier(0.25, 1, 0.5, 1)',
                height: '100%',
            });

            splide.on('moved', function (newIndex) {
                setActiveProductThumbnail(newIndex);
                setProductZoomHintVisible(newIndex);
                // Keep only the active slide's media playing.
                root.querySelectorAll('video[data-site-video]').forEach(function (video) {
                    var slide = video.closest('.splide__slide');
                    if (!slide || !slide.classList.contains('is-active')) {
                        video.pause();
                    }
                });
                root.querySelectorAll('[data-product-youtube]').forEach(function (wrap) {
                    var slide = wrap.closest('.splide__slide');
                    if (slide && slide.classList.contains('is-active')) return;
                    var iframe = wrap.querySelector('iframe');
                    if (!iframe) return;
                    iframe.remove();
                    var playBtn = wrap.querySelector('[data-product-youtube-play]');
                    if (playBtn) playBtn.classList.remove('hidden');
                });
            });

            splide.mount();
            root._productImageSplide = splide;
            root.dataset.splideMounted = 'true';
            setProductZoomHintVisible(splide.index || 0);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initProductImageSplides);
    } else {
        initProductImageSplides();
    }

    document.addEventListener('xpress:live-preview', initProductImageSplides);
})();
</script>
`.trim();

function ensureProductImageSplideAssets(context: ContextData) {
    ensureSplideCoreAssets(context);

    if (hasSplideAssetType(context, "product-image-splide")) return;

    context.bodyAppend?.push(
        {
            type: "product-image-splide",
            content: PRODUCT_IMAGE_SPLIDE_STYLES,
        },
        {
            type: "product-image-splide",
            content: PRODUCT_IMAGE_SPLIDE_INIT_SCRIPT,
        },
    );
}

/** Shared by default + dark PDP — images-only Viewer.js zoom (skips video slides). */
const PRODUCT_IMAGE_VIEWER_ASSETS = `
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/viewerjs/1.11.6/viewer.min.css">
<script src="https://cdnjs.cloudflare.com/ajax/libs/viewerjs/1.11.6/viewer.min.js"></script>
<script>
(function () {
    var gallery = document.querySelector('[data-product-image-gallery]');
    var imageWrap = document.querySelector('[data-product-main-image-wrap]');
    if (!gallery || !imageWrap || typeof Viewer === 'undefined') return;

    var galleryImages = gallery.querySelectorAll('img');
    if (!galleryImages.length) return;

    var hasMultiple = galleryImages.length > 1;

    var viewer = new Viewer(gallery, {
        navbar: hasMultiple,
        title: false,
        tooltip: true,
        movable: true,
        zoomable: true,
        zoomOnWheel: true,
        zoomOnTouch: true,
        slideOnTouch: hasMultiple,
        transition: true,
        fullscreen: true,
        keyboard: true,
        toolbar: {
            zoomIn: 1,
            zoomOut: 1,
            oneToOne: 1,
            reset: 1,
            prev: hasMultiple ? 1 : 0,
            play: 0,
            next: hasMultiple ? 1 : 0,
            rotateLeft: 0,
            rotateRight: 0,
            flipHorizontal: 0,
            flipVertical: 0,
        },
    });

    function getActiveMediaIndex() {
        var splideRoot = imageWrap.querySelector('[data-product-image-splide]');
        if (splideRoot && splideRoot._productImageSplide) {
            return splideRoot._productImageSplide.index;
        }
        var activeThumb = document.querySelector('.thumbnail.active[data-image-index]');
        if (activeThumb) {
            return parseInt(activeThumb.getAttribute('data-image-index') || '0', 10);
        }
        return 0;
    }

    function getViewerIndex(mediaIndex) {
        var thumbs = document.querySelectorAll('.thumbnail[data-image-index]');
        var imageOrdinal = 0;
        for (var i = 0; i < thumbs.length; i++) {
            var idx = parseInt(thumbs[i].getAttribute('data-image-index') || '0', 10);
            var kind = thumbs[i].getAttribute('data-media-kind');
            if (kind === 'video' || kind === 'youtube') continue;
            if (idx === mediaIndex) return imageOrdinal;
            imageOrdinal++;
        }
        return 0;
    }

    imageWrap.addEventListener('click', function (e) {
        var target = e.target;
        if (!target || target.tagName !== 'IMG') return;
        var mediaIndex = getActiveMediaIndex();
        var thumb = document.querySelector('.thumbnail[data-image-index="' + mediaIndex + '"]');
        var kind = thumb ? thumb.getAttribute('data-media-kind') : null;
        if (kind === 'video' || kind === 'youtube') return;
        viewer.view(getViewerIndex(mediaIndex));
    });
})();
</script>
`.trim();

function ensureProductImageViewerAssets(context: ContextData) {
    if (context.bodyAppend?.some((item) => item.type === 'product-image-viewer')) return;
    context.bodyAppend?.push({
        type: 'product-image-viewer',
        content: PRODUCT_IMAGE_VIEWER_ASSETS,
    });
}

export class ProductDetailsController extends PageController {
    constructor(page: any) {
        super(page);
    }

    getTemplateFilename() {
        return 'product-details.html'
    }

    getBlocks() {
        return [
            {
                id: 'product-reviews',
                type: 'product-reviews',
                title: 'Product Reviews',
                description: 'Product Reviews',
                icon: 'image',
                data: {}
            },
            ...this.page?.blocks || []
        ];
    }

    async processContext(context: ContextData, args: any) {
        context.page.product = await productRepository.findBySlug(args?.productSlug, context.siteId);
        if (!context.page.product) {
            return null;
        }

        context.headersAppend.push({
            type: 'xpress-analytics/product-info',
            content: [
                '<script>',
                `globalThis.__XPRESS_PRODUCT_ID="${String(context.page.product?._id)}"`,
                '</script>'
            ].join('\n')
        });

        context.page.reviewSettings = await getReviewSettings(context.siteId, String(context.page.product?._id), context.page.storeSettings, context.page.product);
        context.page.checkoutSettings = await getCheckoutSettings(context.siteId, String(context.page.product?._id), context.whatsappNumber, context.hostname, context.page.storeSettings, context.page.product);

        const deliverySettingsDoc = await deliverySettingsRepository.findBySiteId(String(context.siteId));
        const enabledOptions = (deliverySettingsDoc?.deliveryOptions ?? []).filter((o: any) => o.enabled !== false);
        const defaultOption = enabledOptions.find((o: any) => o.isDefault === true) ?? enabledOptions[0];
        (context.page as any).expectedDelivery = defaultOption
            ? getExpectedDelivery(new Date(), defaultOption)
            : null;

        context.page.productHighlights = getProductHighlights(
            context.page.product,
            context.page.storeSettings,
            defaultOption,
            context.currencySymbol,
        );

        const productIdStr = (context.page.product as any)?._id?.toString?.();
        context.page.productVariants = productIdStr
            ? await productVariantRepository.getProductVariantsForTemplate(
                String(context.siteId),
                productIdStr
            )
            : null;

        context.page.comboOffers = { featured: [], more: [] };
        if (productIdStr && context.page.checkoutSettings?.cartDisabled !== true) {
            try {
                const { taxLabel } = getStoreCountry(context.site);
                const comboOffers = await loadComboOffersForProduct(
                    String(context.siteId),
                    productIdStr,
                    context.getAssetUrl,
                    context.currencySymbol,
                    taxLabel,
                );
                context.page.comboOffers = comboOffers.featured.length > 0
                    ? comboOffers
                    : {
                        featured: comboOffers.more.slice(0, 1),
                        more: comboOffers.more.slice(1),
                    };
            } catch (e) {
                logCaught('Product combo offers failed', e, {
                    productId: productIdStr,
                }, { level: 'warn', siteId: context.siteId ? String(context.siteId) : null });
            }
        }

        // Attach a category (for breadcrumbs) if the product belongs to one.
        // Product docs don't always embed category info; many setups use the
        // categoryProducts join collection.
        try {
            const productIdStr = (context.page.product as any)?._id?.toString?.();
            if (productIdStr) {
                const categoryProduct = await getDb()
                    .collection('categoryProducts')
                    .findOne({ siteId: String(context.siteId), productId: productIdStr });

                const categoryIdStr = (categoryProduct as any)?.categoryId;
                if (categoryIdStr && ObjectId.isValid(categoryIdStr)) {
                    const category = await categoryRepository.findById(categoryIdStr, context.siteId);
                    if (category) {
                        context.page.category = category;
                    }
                }
            }
        } catch (e) {
            logCaught('Product breadcrumb failed', e, {
                productId: (context.page.product as any)?._id?.toString?.(),
            }, { level: 'warn', siteId: context.siteId ? String(context.siteId) : null });
        }

        const productName = String((context.page.product as any)?.name).trim() || '';
        const fullTitle = productName ? `${productName} | ${context.site?.title}` : context.site?.title;
        const mediaItems = Array.isArray(context.page.product?.mediaItems)
            ? context.page.product.mediaItems
            : [];
        if (mediaItems.length > 1) {
            ensureProductImageSplideAssets(context);
        }
        const hasZoomableImages = mediaItems.some(
            (item: any) => item?.kind === 'image' && item?.url,
        );
        if (hasZoomableImages) {
            ensureProductImageViewerAssets(context);
        }
        // Prefer enriched imageUrls (real images, else video posters) for OG/SEO.
        const enrichedImageUrls = context.page.product?.imageUrls;
        const productImageUrl =
            Array.isArray(enrichedImageUrls) && enrichedImageUrls.length > 0
                ? (enrichedImageUrls[0]?.url || null)
                : null;
        if (context.seo) {
            context.seo.title = fullTitle;
            context.seo.description = context.page.product?.description?.trim() ?? '';
            if (productImageUrl) context.seo.imageUrl = productImageUrl;
        }
        (context.page as any).metaTitle = fullTitle;

        context.bodyAppend.push({
            type: 'meta-pixel/tracker/ViewContent',
            content: `
<script>
    if (globalThis.__integrationMeta.meta_pixel === true) {
        fbq('track', 'ViewContent');
    }
</script>
                    `.trim()
        });

        // Product schema for rich results
        const schema = buildProductSchema(context.page.product, context.baseDomain, 'INR');
        let jsonStr = JSON.stringify(schema);
        jsonStr = jsonStr.replace(/<\/script>/gi, '<\\/script>');
        context.headersAppend.push({ type: 'product-schema', content: `<script type="application/ld+json">${jsonStr}</script>` });

        return context;
    }
}