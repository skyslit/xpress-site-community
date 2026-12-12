import { ContextData } from "../renderer";
import { BaseBlockController } from "./base-block";
import { ensureSplideCoreAssets, hasSplideAssetType } from "./splide-assets";

const FOCUSED_TESTIMONIAL_SPLIDE_STYLES = `
<style>
    .focused-testimonial-splide .splide__slide {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
    }
    .focused-testimonial-splide {
        position: relative;
        padding-bottom: 3.5rem;
    }
    .focused-testimonial-splide .splide__pagination {
        bottom: 0.125rem;
        left: 50%;
        transform: translateX(-50%);
        padding: 0;
        gap: 0.75rem;
    }
    .focused-testimonial-splide .splide__pagination__page {
        width: 0.625rem;
        height: 0.625rem;
        margin: 0;
        border: 1.5px solid currentColor;
        background: transparent;
        opacity: 1;
        transform: none;
        transition: background-color 0.2s ease;
    }
    @media (min-width: 1024px) {
        .focused-testimonial-splide .splide__pagination {
            gap: 0.875rem;
        }
        .focused-testimonial-splide .splide__pagination__page {
            width: 0.75rem;
            height: 0.75rem;
            border-width: 2px;
        }
    }
    .focused-testimonial-splide .splide__pagination__page.is-active {
        background: currentColor;
        transform: scale(1);
    }
    .focused-testimonial-splide .splide__arrow {
        top: auto;
        bottom: 0;
        width: 2rem;
        height: 2rem;
        background: transparent;
        opacity: 1;
        transform: none;
        color: inherit;
    }
    .focused-testimonial-splide .splide__arrow svg {
        fill: none;
        width: 1rem;
        height: 1rem;
    }
    .focused-testimonial-splide .splide__arrow--prev {
        left: calc(50% - 5rem);
    }
    .focused-testimonial-splide .splide__arrow--next {
        right: calc(50% - 5rem);
    }
    @media (min-width: 1024px) {
        .focused-testimonial-splide .splide__arrow--prev {
            left: calc(50% - 5.5rem);
        }
        .focused-testimonial-splide .splide__arrow--next {
            right: calc(50% - 5.5rem);
        }
    }
    .focused-testimonial-splide .splide__arrow:disabled {
        opacity: 0.35;
    }
    .focused-testimonial-splide .splide__sr {
        display: none;
    }

    .focused-testimonial-stars {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        margin-bottom: 1.5rem;
    }

    .focused-testimonial-star {
        display: block;
        width: 24px;
        height: 24px;
        flex-shrink: 0;
    }

    .focused-testimonial-star path {
        fill: #f5b301;
    }

    .focused-testimonial-star--empty path {
        fill: #f5b301;
        opacity: 0.35;
    }

    .focused-testimonial-quote {
        position: relative;
        margin: 0 auto;
        max-width: 56rem;
        padding: 0 0.25rem;
    }

    .focused-testimonial-quote::before {
        content: '\u201C';
        position: absolute;
        left: -0.14em;
        top: -0.42em;
        font-family: 'Times New Roman', Times, serif;
        font-size: 6rem;
        line-height: 1;
        font-weight: 400;
        color: #e8e8e8;
        pointer-events: none;
        user-select: none;
    }

    @media (min-width: 768px) and (max-width: 1023px) {
        .focused-testimonial-quote {
            padding-left: 0.75rem;
        }

        .focused-testimonial-quote::before {
            left: 0.2rem;
        }
    }

    @media (max-width: 767px) {
        .focused-testimonial-quote {
            padding-left: 1rem;
            padding-right: 0.5rem;
        }

        .focused-testimonial-quote::before {
            left: 0.35rem;
            top: -0.42em;
        }
    }

    @media (max-width: 639px) {
        .focused-testimonial-quote::before {
            left: 0.5rem;
        }
    }

    .focused-testimonial-quote-text {
        position: relative;
        z-index: 1;
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 6;
        overflow: hidden;
    }

    [data-focused-testimonial-theme="dark"] .focused-testimonial-quote::before {
        color: rgba(255, 255, 255, 0.12);
    }
</style>
`.trim();

const FOCUSED_TESTIMONIAL_SPLIDE_INIT = `
<script>
(function () {
    function initFocusedTestimonials() {
        if (typeof Splide === 'undefined') return;

        document.querySelectorAll('[data-focused-testimonial]').forEach(function (root) {
            if (root.dataset.splideMounted === 'true') return;

            const slideCount = parseInt(root.getAttribute('data-slides-count') || '1', 10);
            const multi = slideCount > 1;

            const splide = new Splide(root, {
                type: multi ? 'fade' : 'slide',
                rewind: multi,
                autoplay: multi,
                interval: 5000,
                pauseOnHover: true,
                pagination: multi,
                arrows: multi,
                drag: multi,
                speed: 500,
                easing: 'cubic-bezier(0.25, 1, 0.5, 1)',
            });

            splide.mount();
            root.dataset.splideMounted = 'true';
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initFocusedTestimonials);
    } else {
        initFocusedTestimonials();
    }

    document.addEventListener('xpress:live-preview', initFocusedTestimonials);
})();
</script>
`.trim();

function ensureFocusedTestimonialSplideAssets(context: ContextData): void {
    ensureSplideCoreAssets(context);

    if (hasSplideAssetType(context, "focused-testimonial-splide")) return;

    context.bodyAppend?.push(
        {
            type: "focused-testimonial-splide",
            content: FOCUSED_TESTIMONIAL_SPLIDE_STYLES,
        },
        {
            type: "focused-testimonial-splide",
            content: FOCUSED_TESTIMONIAL_SPLIDE_INIT,
        },
    );
}

export class FocusedTestimonialBlockController extends BaseBlockController {
    constructor(page: any, block: any) {
        super(page, block);
    }

    getTemplateFilename(): string {
        return "blocks/focused-testimonial.html";
    }

    async processBlock(block: any, context: ContextData): Promise<any> {
        ensureFocusedTestimonialSplideAssets(context);
        return block;
    }
}
