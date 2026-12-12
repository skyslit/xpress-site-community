import { ContextData } from "../renderer";
import { BaseBlockController } from "./base-block";
import { resolveResponsiveImage } from "../renderer-utils/responsive-image";

const MIN_LOGO_CAROUSAL_ITEMS = 15;

function expandLogosForCarousel(
    logos: Array<{ imageId?: string | null; [key: string]: unknown }>,
) {
    const valid = logos.filter((logo) => logo?.imageId);

    if (valid.length === 0) {
        return [];
    }

    if (valid.length >= MIN_LOGO_CAROUSAL_ITEMS) {
        return valid;
    }

    const expanded: typeof valid = [];

    while (expanded.length < MIN_LOGO_CAROUSAL_ITEMS) {
        for (const logo of valid) {
            expanded.push({ ...logo });
            if (expanded.length >= MIN_LOGO_CAROUSAL_ITEMS) {
                break;
            }
        }
    }

    return expanded;
}

export class LogoCarousalBlockController extends BaseBlockController {
    constructor(page: any, block: any) {
        super(page, block);
    }

    getTemplateFilename(): string {
        return "blocks/logo-carousal.html";
    }

    async processBlock(block: any, _context: ContextData): Promise<any> {
        block.data.siteId = this.page.siteId;

        const siteId = String(this.page.siteId);
        const sourceLogos = Array.isArray(block.data.logos) ? block.data.logos : [];
        block.data.logos = expandLogosForCarousel(sourceLogos).map((logo) => ({
            ...logo,
            imageSrcs: resolveResponsiveImage(siteId, logo),
        }));

        const headersAppend = _context.headersAppend ?? [];
        const style = headersAppend.find((item) => item.type === "logo-carousal-style");
        if (!style) {
            headersAppend.push({
                type: "logo-carousal-style",
                content: `
                <style>
                    .logo-track-wrapper {
                    position: relative;
                    overflow: hidden;
                    white-space: nowrap;
                    -webkit-mask-image: linear-gradient(
                        to right,
                        transparent 0%,
                        #000 14%,
                        #000 86%,
                        transparent 100%
                    );
                    mask-image: linear-gradient(
                        to right,
                        transparent 0%,
                        #000 14%,
                        #000 86%,
                        transparent 100%
                    );
                    }

                    .logo-track {
                    display: inline-flex;
                    align-items: center;
                    gap: 4rem;
                    animation: marquee 120s linear infinite;
                    }

                    .logo-track:hover {
                    animation-play-state: paused;
                    }

                    /* Base = medium (keeps old HTML without --size modifiers sized correctly) */
                    .logo-carousal-image {
                    height: 120px;
                    max-height: 120px;
                    width: auto;
                    max-width: 10rem;
                    object-fit: contain;
                    object-position: center;
                    flex-shrink: 0;
                    }

                    .logo-carousal-image--small {
                    height: 72px;
                    max-height: 72px;
                    max-width: 7rem;
                    }

                    .logo-carousal-image--large {
                    height: 160px;
                    max-height: 160px;
                    max-width: 13rem;
                    }

                    @media (max-width: 767px) {
                    .logo-carousal-image {
                    height: 85px;
                    max-height: 85px;
                    max-width: 7rem;
                    }

                    .logo-carousal-image--small {
                    height: 56px;
                    max-height: 56px;
                    max-width: 5rem;
                    }

                    .logo-carousal-image--large {
                    height: 110px;
                    max-height: 110px;
                    max-width: 9rem;
                    }
                    }

                    @keyframes marquee {
                    from { transform: translateX(0); }
                    to { transform: translateX(-50%); } /* -50% because content is doubled */
                    }
                </style>
                `,
            });
            _context.headersAppend = headersAppend;
        }

        return block;
    }
}
