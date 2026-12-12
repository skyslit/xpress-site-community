import { ContextData } from "../renderer";
import { BaseBlockController } from "./base-block";
import { enrichButtonAction } from "./button-action-enricher";
import {
    expiryAtToUnixSeconds,
    isExpiryPassed,
    resolveBlockExpiryAt,
} from "./event-countdown-expiry";

const MODERN_COUNTDOWN_STYLES = `
<style>
    .modern-event-countdown {
        background-color: var(--modern-countdown-bg, #000);
        color: #fff;
    }

    .modern-event-countdown__inner {
        display: flex;
        flex-direction: column;
        align-items: stretch;
        justify-content: space-between;
        gap: 2rem;
        padding: 2rem 1.25rem;
    }

    @media (min-width: 1024px) {
        .modern-event-countdown__inner {
            padding: 2.5rem 2rem;
        }
    }

    @media (min-width: 1280px) {
        .modern-event-countdown__inner {
            flex-direction: row;
            align-items: center;
            gap: 3rem;
            padding: 3rem 3rem;
        }
    }

    .modern-event-countdown__content {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 1.25rem;
        flex: 1;
        min-width: 0;
    }

    .modern-event-countdown__timer {
        flex-wrap: wrap;
        gap: 12px;
        flex-shrink: 0;
    }

    .modern-event-countdown__timer--mobile {
        display: flex;
        justify-content: center;
    }

    @media (max-width: 1279px) {
        .modern-event-countdown__inner {
            align-items: center;
            text-align: center;
        }

        .modern-event-countdown__content {
            align-items: center;
            width: 100%;
        }

        .modern-event-countdown__subtext,
        .modern-event-countdown__title {
            text-align: center;
        }

        .modern-event-countdown__subtext,
        .modern-event-countdown__title {
            max-width: 24rem;
        }

        .modern-event-countdown__timer--mobile {
            align-self: center;
            justify-content: center;
            width: 100%;
            margin-top: 1.25rem;
            margin-bottom: 1.25rem;
        }

        .modern-event-countdown__cta--mobile {
            max-width: min(100%, 18rem);
        }

        .modern-event-countdown__cta--mobile .modern-event-countdown__cta-label {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
    }

    @media (max-width: 639px) {
        .modern-event-countdown__subtext,
        .modern-event-countdown__title {
            max-width: 15rem;
        }

        .modern-event-countdown__cta--mobile {
            max-width: min(100%, calc(100vw - 2.5rem));
        }

        .modern-event-countdown__timer--mobile {
            gap: 8px;
            margin-top: 10px;
            margin-bottom: 10px;
        }

        .modern-event-countdown__timer--mobile .modern-event-countdown__unit {
            min-width: 68px;
            padding: 12px 8px;
            border-radius: 10px;
        }

        .modern-event-countdown__timer--mobile .modern-event-countdown__unit-value {
            font-size: 28px;
        }

        .modern-event-countdown__timer--mobile .modern-event-countdown__unit-label {
            margin-top: 6px;
            font-size: 10px;
            letter-spacing: 0.1em;
        }
    }

    @media (min-width: 768px) and (max-width: 1279px) {
        .modern-event-countdown__subtext,
        .modern-event-countdown__title {
            max-width: 28rem;
        }

        .modern-event-countdown__timer--mobile {
            margin-top: 1.75rem;
            margin-bottom: 1.75rem;
        }
    }

    @media (min-width: 1024px) and (max-width: 1279px) {
        .modern-event-countdown__subtext,
        .modern-event-countdown__title {
            max-width: 32rem;
        }

        .modern-event-countdown__timer--mobile {
            margin-top: 2rem;
            margin-bottom: 2rem;
        }
    }

    .modern-event-countdown__timer--desktop {
        display: none;
    }

    .modern-event-countdown__cta--desktop {
        display: none !important;
    }

    @media (min-width: 1280px) {
        .modern-event-countdown__timer--mobile,
        .modern-event-countdown__cta--mobile {
            display: none !important;
        }

        .modern-event-countdown__timer--desktop {
            display: flex;
            justify-content: flex-end;
            gap: 16px;
        }

        .modern-event-countdown__cta--desktop {
            display: inline-flex !important;
        }
    }

    .modern-event-countdown__unit {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        min-width: 88px;
        padding: 18px 14px;
        border-radius: 12px;
        background-color: #262626;
    }

    @media (min-width: 768px) {
        .modern-event-countdown__unit {
            min-width: 100px;
            padding: 22px 18px;
        }
    }

    @media (min-width: 1024px) {
        .modern-event-countdown__unit {
            min-width: 112px;
            padding: 24px 20px;
        }
    }

    .modern-event-countdown__unit-value {
        font-family: 'Inter', sans-serif;
        font-size: 36px;
        font-weight: 600;
        line-height: 1;
        color: #fff;
        font-variant-numeric: tabular-nums;
    }

    @media (min-width: 768px) {
        .modern-event-countdown__unit-value {
            font-size: 40px;
        }
    }

    @media (min-width: 1024px) {
        .modern-event-countdown__unit-value {
            font-size: 44px;
        }
    }

    .modern-event-countdown__unit-label {
        margin-top: 10px;
        font-family: 'Inter', sans-serif;
        font-size: 12px;
        font-weight: 600;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: #a3a3a3;
    }
</style>
`.trim();

const MODERN_COUNTDOWN_INIT = `
<script>
(function () {
    function padTwo(value) {
        return String(value).padStart(2, '0');
    }

    function getModernCountdownSection(host) {
        return host.closest('.modern-event-countdown');
    }

    function hideModernCountdownBlock(hostOrSection) {
        var section = hostOrSection.classList && hostOrSection.classList.contains('modern-event-countdown')
            ? hostOrSection
            : getModernCountdownSection(hostOrSection);
        if (!section || section.dataset.modernCountdownHidden === 'true') return;

        section.style.display = 'none';
        section.setAttribute('aria-hidden', 'true');
        section.dataset.modernCountdownHidden = 'true';

        var timerId = section.dataset.modernCountdownTimerId;
        if (timerId) {
            window.clearInterval(parseInt(timerId, 10));
            delete section.dataset.modernCountdownTimerId;
        }
    }

    function isModernCountdownExpired(expiryUnix) {
        if (!expiryUnix) return false;
        return Date.now() >= expiryUnix * 1000;
    }

    function hideExpiredModernCountdowns() {
        document.querySelectorAll('.modern-event-countdown[data-expiry-unix]').forEach(function (section) {
            var expiryUnix = parseInt(section.getAttribute('data-expiry-unix') || '0', 10);
            if (isModernCountdownExpired(expiryUnix)) {
                hideModernCountdownBlock(section);
            }
        });
    }

    function updateModernCountdownSection(section) {
        if (!section || section.dataset.modernCountdownHidden === 'true') return;

        var expiryUnix = parseInt(section.getAttribute('data-expiry-unix') || '0', 10);
        if (!expiryUnix) return;

        var expiryMs = expiryUnix * 1000;
        if (Date.now() >= expiryMs) {
            hideModernCountdownBlock(section);
            return;
        }

        var diffMs = Math.max(0, expiryMs - Date.now());
        var totalSeconds = Math.floor(diffMs / 1000);
        var days = Math.floor(totalSeconds / 86400);
        var hours = Math.floor((totalSeconds % 86400) / 3600);
        var minutes = Math.floor((totalSeconds % 3600) / 60);
        var seconds = totalSeconds % 60;

        var units = {
            days: days,
            hours: hours,
            minutes: minutes,
            seconds: seconds,
        };

        section.querySelectorAll('[data-modern-event-countdown]').forEach(function (host) {
            Object.keys(units).forEach(function (key) {
                var valueEl = host.querySelector('[data-countdown-unit="' + key + '"] [data-countdown-value]');
                if (valueEl) {
                    valueEl.textContent = padTwo(units[key]);
                }
            });
        });
    }

    function applyModernCountdownSectionBackground(section) {
        var bg = section.getAttribute('data-modern-countdown-bg');
        if (!bg) return;
        section.style.setProperty('--modern-countdown-bg', bg);
        section.style.backgroundColor = bg;
    }

    function initModernCountdowns() {
        document.querySelectorAll('.modern-event-countdown[data-modern-countdown-bg]').forEach(applyModernCountdownSectionBackground);

        hideExpiredModernCountdowns();

        document.querySelectorAll('.modern-event-countdown[data-expiry-unix]').forEach(function (section) {
            if (section.dataset.modernCountdownHidden === 'true') return;
            if (section.dataset.modernCountdownTimerId) return;

            var expiryUnix = parseInt(section.getAttribute('data-expiry-unix') || '0', 10);
            if (isModernCountdownExpired(expiryUnix)) {
                hideModernCountdownBlock(section);
                return;
            }

            updateModernCountdownSection(section);
            var timerId = window.setInterval(function () {
                if (!section.isConnected) {
                    window.clearInterval(timerId);
                    return;
                }
                updateModernCountdownSection(section);
            }, 1000);
            section.dataset.modernCountdownTimerId = String(timerId);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', hideExpiredModernCountdowns);
    } else {
        hideExpiredModernCountdowns();
    }

    if (document.readyState === 'complete') {
        initModernCountdowns();
    } else {
        window.addEventListener('load', initModernCountdowns);
    }

    document.addEventListener('xpress:live-preview', initModernCountdowns);
})();
</script>
`.trim();

function ensureModernEventCountdownAssets(context: ContextData): void {
    if (context.bodyAppend?.some((item) => item.type === "modern-event-countdown")) {
        return;
    }

    context.bodyAppend?.push(
        {
            type: "modern-event-countdown",
            content: MODERN_COUNTDOWN_STYLES,
        },
        {
            type: "modern-event-countdown",
            content: MODERN_COUNTDOWN_INIT,
        },
    );
}

export class ModernEventCountdownBlockController extends BaseBlockController {
    constructor(page: any, block: any) {
        super(page, block);
    }

    getTemplateFilename(): string {
        return "blocks/modern-event-countdown.html";
    }

    async processBlock(block: any, context: ContextData): Promise<any> {
        const expiryAt = resolveBlockExpiryAt(block.data);

        if (isExpiryPassed(expiryAt)) {
            block.data.dontRender = true;
        } else {
            block.data.dontRender = false;
            const unix = expiryAtToUnixSeconds(expiryAt);
            if (unix !== null) {
                block.data.countdownUnix = unix;
            }
        }

        if (!block.data.dontRender) {
            ensureModernEventCountdownAssets(context);

            if (block.data.buttonAction) {
                await enrichButtonAction(block.data.buttonAction, String(this.page.siteId));
            }
        }

        return block;
    }
}
