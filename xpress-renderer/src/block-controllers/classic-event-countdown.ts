import { ContextData } from "../renderer";
import { BaseBlockController } from "./base-block";
import { enrichButtonAction } from "./button-action-enricher";
import { ensureFlipdownCoreAssets, hasFlipdownAssetType } from "./flipdown-assets";
import {
    expiryAtToUnixSeconds,
    isExpiryPassed,
    resolveBlockExpiryAt,
} from "./event-countdown-expiry";

const CLASSIC_COUNTDOWN_STYLES = `
<style>
    .classic-event-countdown {
        color: #fff;
    }

    .classic-event-countdown__inner {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1.75rem;
        padding: 2.5rem 1.25rem;
        text-align: center;
    }

    @media (min-width: 768px) {
        .classic-event-countdown__inner {
            gap: 2rem;
            padding: 3rem 1.5rem;
        }
    }

    .classic-event-countdown__flipdown-host {
        display: flex;
        justify-content: center;
        width: 100%;
        overflow-x: auto;
        padding-bottom: 0.25rem;
    }

    .classic-event-countdown .flipdown {
        margin: 0 auto;
    }

    .classic-event-countdown .flipdown.flipdown__theme-light .rotor-group-heading:before {
        color: #fff;
        font-family: 'IBM Plex Sans', sans-serif;
        font-size: 0.6875rem;
        font-weight: 500;
        letter-spacing: 0.12em;
        text-transform: uppercase;
    }

    .classic-event-countdown .flipdown.flipdown__theme-light .rotor,
    .classic-event-countdown .flipdown.flipdown__theme-light .rotor-top,
    .classic-event-countdown .flipdown.flipdown__theme-light .rotor-leaf-front {
        color: #111;
        background-color: #fff;
    }

    .classic-event-countdown .flipdown.flipdown__theme-light .rotor-bottom,
    .classic-event-countdown .flipdown.flipdown__theme-light .rotor-leaf-rear {
        color: #222;
        background-color: #f3f3f3;
    }

    .classic-event-countdown .flipdown.flipdown__theme-light .rotor-group:nth-child(n+2):nth-child(-n+3):before,
    .classic-event-countdown .flipdown.flipdown__theme-light .rotor-group:nth-child(n+2):nth-child(-n+3):after {
        background-color: #fff;
    }

    .classic-event-countdown .flipdown.flipdown__theme-light .rotor:after {
        border-top-color: rgba(0, 0, 0, 0.12);
    }

    .classic-event-countdown__cta {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.375rem;
        border: 1.5px solid #fff;
        border-radius: 0;
        background: transparent;
        padding: 0.75rem 1.75rem;
        font-family: 'IBM Plex Sans', sans-serif;
        font-size: 0.9375rem;
        font-weight: 500;
        line-height: 1;
        color: #fff;
        text-decoration: none;
        transition: background-color 0.2s ease, border-color 0.2s ease;
    }

    .classic-event-countdown__cta:hover {
        background-color: rgba(255, 255, 255, 0.1);
        border-color: rgba(255, 255, 255, 0.9);
    }
</style>
`.trim();

const CLASSIC_COUNTDOWN_INIT = `
<script>
(function () {
    function getClassicCountdownSection(host) {
        return host.closest('.classic-event-countdown');
    }

    function hideClassicCountdownBlock(host) {
        var section = getClassicCountdownSection(host);
        if (!section || section.dataset.classicCountdownHidden === 'true') return;

        section.style.display = 'none';
        section.setAttribute('aria-hidden', 'true');
        section.dataset.classicCountdownHidden = 'true';
    }

    function isClassicCountdownExpired(host) {
        var expiryUnix = parseInt(host.getAttribute('data-expiry-unix') || '0', 10);
        if (!expiryUnix) return false;

        return Date.now() >= expiryUnix * 1000;
    }

    function hideExpiredClassicCountdowns() {
        document.querySelectorAll('[data-classic-event-countdown]').forEach(function (host) {
            if (isClassicCountdownExpired(host)) {
                hideClassicCountdownBlock(host);
            }
        });
    }

    function watchClassicCountdownExpiry(host) {
        if (host.dataset.expiryWatcherId) return;

        var expiryUnix = parseInt(host.getAttribute('data-expiry-unix') || '0', 10);
        if (!expiryUnix) return;

        var expiryMs = expiryUnix * 1000;

        function checkExpiry() {
            if (!host.isConnected) {
                var detachedId = host.dataset.expiryWatcherId;
                if (detachedId) {
                    window.clearInterval(parseInt(detachedId, 10));
                    delete host.dataset.expiryWatcherId;
                }
                return;
            }

            if (Date.now() >= expiryMs) {
                hideClassicCountdownBlock(host);

                var timerId = host.dataset.expiryWatcherId;
                if (timerId) {
                    window.clearInterval(parseInt(timerId, 10));
                    delete host.dataset.expiryWatcherId;
                }
            }
        }

        host.dataset.expiryWatcherId = String(window.setInterval(checkExpiry, 1000));
    }

    function initClassicCountdowns() {
        hideExpiredClassicCountdowns();

        if (typeof FlipDown === 'undefined') return false;

        var mountedAny = false;

        document.querySelectorAll('[data-classic-event-countdown]').forEach(function (host) {
            if (host.dataset.flipdownMounted === 'true') return;
            if (isClassicCountdownExpired(host)) return;

            var flipdownId = host.getAttribute('data-flipdown-id');
            var expiryUnix = parseInt(host.getAttribute('data-expiry-unix') || '0', 10);
            if (!flipdownId || !expiryUnix) return;

            var flipEl = document.getElementById(flipdownId);
            if (!flipEl) return;

            watchClassicCountdownExpiry(host);

            new FlipDown(expiryUnix, flipdownId, {
                theme: 'light',
                headings: ['Days', 'Hours', 'Mins', 'Secs'],
            }).start();

            host.dataset.flipdownMounted = 'true';
            mountedAny = true;
        });

        return mountedAny;
    }

    function bootClassicCountdowns() {
        hideExpiredClassicCountdowns();

        if (initClassicCountdowns()) return;

        var attempts = 0;
        var timer = window.setInterval(function () {
            attempts += 1;
            if (initClassicCountdowns() || attempts >= 40) {
                window.clearInterval(timer);
            }
        }, 50);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', hideExpiredClassicCountdowns);
    } else {
        hideExpiredClassicCountdowns();
    }

    if (document.readyState === 'complete') {
        bootClassicCountdowns();
    } else {
        window.addEventListener('load', bootClassicCountdowns);
    }

    document.addEventListener('xpress:live-preview', bootClassicCountdowns);
})();
</script>
`.trim();

function ensureClassicEventCountdownAssets(context: ContextData): void {
    ensureFlipdownCoreAssets(context);

    if (hasFlipdownAssetType(context, "classic-event-countdown")) return;

    context.bodyAppend?.push(
        {
            type: "classic-event-countdown",
            content: CLASSIC_COUNTDOWN_STYLES,
        },
        {
            type: "classic-event-countdown",
            content: CLASSIC_COUNTDOWN_INIT,
        },
    );
}

export class ClassicEventCountdownBlockController extends BaseBlockController {
    constructor(page: any, block: any) {
        super(page, block);
    }

    getTemplateFilename(): string {
        return "blocks/classic-event-countdown.html";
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
            ensureClassicEventCountdownAssets(context);

            if (block.data.buttonAction) {
                await enrichButtonAction(block.data.buttonAction, String(this.page.siteId));
            }
        }

        return block;
    }
}
