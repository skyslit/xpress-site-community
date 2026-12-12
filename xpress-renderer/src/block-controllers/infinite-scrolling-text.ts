import { ContextData } from "../renderer";
import { BaseBlockController } from "./base-block";

const MIN_SCROLLING_PHRASES = 10;

function expandPhrasesForMarquee(
    phrases: Array<{ text?: string | null; [key: string]: unknown }>,
) {
    const valid = phrases.filter((phrase) => phrase?.text?.trim());

    if (valid.length === 0) {
        return [];
    }

    if (valid.length >= MIN_SCROLLING_PHRASES) {
        return valid;
    }

    const expanded: typeof valid = [];

    while (expanded.length < MIN_SCROLLING_PHRASES) {
        for (const phrase of valid) {
            expanded.push({ ...phrase });
            if (expanded.length >= MIN_SCROLLING_PHRASES) {
                break;
            }
        }
    }

    return expanded;
}

export class InfiniteScrollingTextBlockController extends BaseBlockController {
    constructor(page: any, block: any) {
        super(page, block);
    }

    getTemplateFilename(): string {
        return "blocks/infinite-scrolling-text.html";
    }

    async processBlock(block: any, context: ContextData): Promise<any> {
        const sourcePhrases = Array.isArray(block.data.phrases) ? block.data.phrases : [];
        block.data.phrases = expandPhrasesForMarquee(sourcePhrases);

        const headersAppend = context.headersAppend ?? [];
        const style = headersAppend.find((item) => item.type === "infinite-scrolling-text-style");
        if (!style) {
            headersAppend.push({
                type: "infinite-scrolling-text-style",
                content: `
                <style>
                    .infinite-scrolling-text-wrapper {
                        overflow: hidden;
                        white-space: nowrap;
                        border-top: 1px solid var(--border, #e5e7eb);
                        border-bottom: 1px solid var(--border, #e5e7eb);
                    }

                    .infinite-scrolling-text-track {
                        display: inline-flex;
                        align-items: center;
                        gap: 0;
                        padding: 1.25rem 0;
                        animation: infinite-scrolling-text-marquee 60s linear infinite;
                    }

                    .infinite-scrolling-text-track:hover {
                        animation-play-state: paused;
                    }

                    @media (min-width: 768px) {
                        .infinite-scrolling-text-track {
                            padding: 1.5rem 0;
                        }
                    }

                    @keyframes infinite-scrolling-text-marquee {
                        from { transform: translateX(0); }
                        to { transform: translateX(-50%); }
                    }
                </style>
                `,
            });
            context.headersAppend = headersAppend;
        }

        return block;
    }
}
