import { ContextData } from "../renderer";
import { BaseBlockController } from "./base-block";

function hasFaqSectionAssetType(context: ContextData): boolean {
    return Boolean(context.bodyAppend?.some((item) => item.type === "faq-section"));
}

const FAQ_ANIMATION_MS = 400;
const FAQ_EASING = "cubic-bezier(0.4, 0, 0.2, 1)";

const FAQ_SECTION_STYLES = `
<style>
    .faq-section-accordion summary {
        list-style: none;
        cursor: pointer;
        transition: padding-bottom ${FAQ_ANIMATION_MS}ms ${FAQ_EASING};
    }
    .faq-section-accordion summary::-webkit-details-marker {
        display: none;
    }
    .faq-section-accordion .faq-section-chevron {
        flex-shrink: 0;
        transition: transform ${FAQ_ANIMATION_MS}ms ${FAQ_EASING};
    }
    .faq-section-accordion .faq-section-item--open .faq-section-chevron {
        transform: rotate(180deg);
    }
    .faq-section-accordion .faq-section-item--open .faq-section-question {
        font-weight: 500;
    }
    .faq-section-accordion .faq-section-item--open > summary {
        padding-bottom: 0 !important;
    }
    .faq-section-accordion .faq-section-answer-panel {
        overflow: hidden;
        height: 0;
    }
    .faq-section-accordion .faq-section-answer-inner {
        overflow: hidden;
    }
    .faq-section-accordion .faq-section-answer {
        margin-top: 0;
        padding-top: 0;
    }
    .faq-section-accordion .faq-section-answer p {
        margin-top: 0;
    }
    @media (prefers-reduced-motion: reduce) {
        .faq-section-accordion summary,
        .faq-section-accordion .faq-section-chevron {
            transition: none;
        }
    }
</style>
`.trim();

const FAQ_SECTION_INIT = `
<script>
(function () {
    var ANIMATION_MS = ${FAQ_ANIMATION_MS};
    var EASING = "${FAQ_EASING}";
    var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function isOpen(detail) {
        return detail.classList.contains("faq-section-item--open");
    }

    function setExpanded(detail, expanded) {
        var summary = detail.querySelector("summary");
        if (summary) summary.setAttribute("aria-expanded", expanded ? "true" : "false");
    }

    function resetPanel(panel) {
        panel.style.height = "";
        panel.style.overflow = "";
        panel.style.transition = "";
        panel.style.willChange = "";
    }

    function cancelFaqAnimation(detail) {
        var state = detail._faqState;
        if (!state) return;
        if (state.timer) window.clearTimeout(state.timer);
        if (state.onTransitionEnd && state.panel) {
            state.panel.removeEventListener("transitionend", state.onTransitionEnd);
        }
        delete detail._faqState;
    }

    function finishOpen(detail, panel) {
        var state = detail._faqState;
        if (!state || state.finished) return;
        state.finished = true;
        if (state.timer) window.clearTimeout(state.timer);
        if (state.onTransitionEnd) {
            panel.removeEventListener("transitionend", state.onTransitionEnd);
        }
        delete detail._faqState;
        resetPanel(panel);
        panel.style.height = "auto";
    }

    function finishClose(detail, panel) {
        var state = detail._faqState;
        if (!state || state.finished) return;
        state.finished = true;
        if (state.timer) window.clearTimeout(state.timer);
        if (state.onTransitionEnd) {
            panel.removeEventListener("transitionend", state.onTransitionEnd);
        }
        delete detail._faqState;
        detail.open = false;
        setExpanded(detail, false);
        resetPanel(panel);
    }

    function animatePanel(detail, panel, toHeight, mode, onComplete) {
        cancelFaqAnimation(detail);

        if (reducedMotion) {
            onComplete();
            return;
        }

        var state = {
            panel: panel,
            mode: mode,
            finished: false,
            timer: null,
            onTransitionEnd: null,
        };
        detail._faqState = state;

        panel.style.overflow = "hidden";
        panel.style.willChange = "height";
        panel.style.transition = "height " + ANIMATION_MS + "ms " + EASING;

        state.onTransitionEnd = function (e) {
            if (e.target !== panel || e.propertyName !== "height") return;
            onComplete();
        };
        panel.addEventListener("transitionend", state.onTransitionEnd);

        state.timer = window.setTimeout(onComplete, ANIMATION_MS + 100);

        window.requestAnimationFrame(function () {
            panel.style.height = toHeight + "px";
        });
    }

    function closeDetail(detail) {
        var panel = detail.querySelector(".faq-section-answer-panel");

        if (!isOpen(detail)) {
            cancelFaqAnimation(detail);
            detail.open = false;
            setExpanded(detail, false);
            if (panel) resetPanel(panel);
            return;
        }

        if (!panel) {
            cancelFaqAnimation(detail);
            detail.classList.remove("faq-section-item--open");
            detail.open = false;
            setExpanded(detail, false);
            return;
        }

        cancelFaqAnimation(detail);
        detail.classList.remove("faq-section-item--open");
        setExpanded(detail, false);

        detail.open = true;
        var startHeight = panel.scrollHeight;
        panel.style.height = startHeight + "px";
        panel.offsetHeight;

        animatePanel(detail, panel, 0, "close", function () {
            finishClose(detail, panel);
        });
    }

    function openDetail(detail, root) {
        root.querySelectorAll("details.faq-section-item--open").forEach(function (other) {
            if (other !== detail) closeDetail(other);
        });

        var panel = detail.querySelector(".faq-section-answer-panel");

        if (!panel) {
            cancelFaqAnimation(detail);
            detail.classList.add("faq-section-item--open");
            detail.open = true;
            setExpanded(detail, true);
            return;
        }

        if (isOpen(detail)) return;

        cancelFaqAnimation(detail);

        detail.open = true;
        setExpanded(detail, true);
        detail.classList.add("faq-section-item--open");

        panel.style.overflow = "hidden";
        panel.style.height = "0px";
        panel.style.transition = "none";
        panel.offsetHeight;

        var targetHeight = panel.scrollHeight;

        if (reducedMotion) {
            detail.open = true;
            resetPanel(panel);
            panel.style.height = "auto";
            return;
        }

        animatePanel(detail, panel, targetHeight, "open", function () {
            finishOpen(detail, panel);
        });
    }

    function initFaqSections() {
        document.querySelectorAll("[data-faq-section]").forEach(function (root) {
            if (root.dataset.faqBound === "true") return;
            root.dataset.faqBound = "true";

            root.querySelectorAll("details.faq-section-item").forEach(function (detail) {
                var panel = detail.querySelector(".faq-section-answer-panel");

                if (detail.open && panel) {
                    detail.classList.add("faq-section-item--open");
                    panel.style.height = "auto";
                    setExpanded(detail, true);
                } else if (detail.open) {
                    detail.classList.add("faq-section-item--open");
                    setExpanded(detail, true);
                } else {
                    setExpanded(detail, false);
                    if (panel) resetPanel(panel);
                }

                var summary = detail.querySelector("summary");
                if (!summary) return;

                summary.addEventListener("click", function (e) {
                    e.preventDefault();
                    if (isOpen(detail)) {
                        closeDetail(detail);
                    } else {
                        openDetail(detail, root);
                    }
                });
            });
        });
    }

    initFaqSections();
    document.addEventListener("xpress:live-preview", initFaqSections);
})();
</script>
`.trim();

function ensureFaqSectionAssets(context: ContextData): void {
    if (hasFaqSectionAssetType(context)) return;

    context.bodyAppend?.push(
        {
            type: "faq-section",
            content: FAQ_SECTION_STYLES,
        },
        {
            type: "faq-section",
            content: FAQ_SECTION_INIT,
        },
    );
}

export class FaqSectionBlockController extends BaseBlockController {
    constructor(page: any, block: any) {
        super(page, block);
    }

    getTemplateFilename(): string {
        return "blocks/faq-section.html";
    }

    async processBlock(block: any, context: ContextData): Promise<any> {
        ensureFaqSectionAssets(context);
        return block;
    }
}
