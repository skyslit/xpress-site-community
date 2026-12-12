import { ContextData } from "../renderer";
import { BaseBlockController } from "./base-block";
import { enrichButtonActionsInItems } from "./button-action-enricher";
import { ensureSplideCoreAssets, hasSplideAssetType } from "./splide-assets";
import { resolveResponsiveImage } from "../renderer-utils/responsive-image";
import { resolveSiteVideosForRender } from "../renderer-utils/site-video";

const SPLIDE_PAGINATION_STYLES = `
<style>
    .hero-carousal-splide .splide__pagination {
        bottom: 1.5rem;
        padding: 0;
        gap: 0.625rem;
    }
    @media (min-width: 768px) {
        .hero-carousal-splide .splide__pagination {
            bottom: 2rem;
        }
    }
    @media (min-width: 1024px) {
        .hero-carousal-splide .splide__pagination {
            gap: 0.75rem;
        }
        .hero-carousal-splide .splide__pagination__page {
            width: 0.875rem;
            height: 0.875rem;
            border-width: 2px;
        }
    }
    .hero-carousal-splide .splide__pagination__page {
        width: 0.625rem;
        height: 0.625rem;
        margin: 0;
        border: 1.5px solid #fff;
        background: transparent;
        opacity: 1;
        transform: none;
        transition: background-color 0.2s ease;
    }
    .hero-carousal-splide .splide__pagination__page.is-active {
        background: #fff;
        transform: scale(1);
    }
    .hero-carousal-splide .splide__pagination__page:hover {
        background: rgba(255, 255, 255, 0.35);
    }
    .hero-carousal-splide .splide__pagination__page.is-active:hover {
        background: #fff;
    }
    .hero-carousal-splide .splide__sr {
        display: none;
    }
</style>
`.trim();

const SPLIDE_INIT_SCRIPT = `
<script>
(function () {
    function initHeroCarousals() {
        if (typeof Splide === 'undefined') return;

        document.querySelectorAll('[data-hero-carousal]').forEach(function (root) {
            if (root.dataset.splideMounted === 'true') return;

            const slideCount = parseInt(root.getAttribute('data-slides-count') || '1', 10);
            const multi = slideCount > 1;

            const splide = new Splide(root, {
                type: multi ? 'fade' : 'slide',
                rewind: multi,
                autoplay: multi,
                interval: 5000,
                pauseOnHover: multi,
                pauseOnFocus: true,
                pagination: multi,
                arrows: false,
                drag: multi,
                speed: 600,
                easing: 'cubic-bezier(0.25, 1, 0.5, 1)',
                height: '100%',
            });

            splide.mount();
            root.dataset.splideMounted = 'true';
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initHeroCarousals);
    } else {
        initHeroCarousals();
    }

    document.addEventListener('xpress:live-preview', initHeroCarousals);
})();
</script>
`.trim();

function ensureHeroCarousalSplideAssets(context: ContextData) {
    ensureSplideCoreAssets(context);

    if (hasSplideAssetType(context, "hero-carousal-splide")) return;

    context.bodyAppend?.push(
        {
            type: "hero-carousal-splide",
            content: SPLIDE_PAGINATION_STYLES,
        },
        {
            type: "hero-carousal-splide",
            content: SPLIDE_INIT_SCRIPT,
        },
    );
}

export class HeroCarousalBlockController extends BaseBlockController {
    constructor(page: any, block: any) {
        super(page, block);
    }

    getTemplateFilename(): string {
        return 'blocks/hero-carousal.html';
    }

    async processBlock(block: any, context: ContextData): Promise<any> {
        block.data.siteId = this.page.siteId;
        ensureHeroCarousalSplideAssets(context);

        if (Array.isArray(block.data.slides)) {
            const siteId = String(this.page.siteId);
            await enrichButtonActionsInItems(block.data.slides, siteId);
            const videosById = await resolveSiteVideosForRender(
                siteId,
                block.data.slides.map((slide: any) => slide?.videoId),
            );
            block.data.slides = block.data.slides.map((slide: any) => {
                const videoRender = slide?.videoId
                    ? videosById.get(slide.videoId) || null
                    : null;
                return {
                    ...slide,
                    videoRender,
                    imageSrcs: slide?.videoId ? null : resolveResponsiveImage(siteId, slide),
                };
            });
        }

        return block;
    }
}
