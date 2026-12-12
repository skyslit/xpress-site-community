// Helper to get UTC timestamp (replaces moment.utc().valueOf())
function getUtcTimestamp(): number {
    return Date.now();
}

// Helper to get base domain from global site data
function getBaseDomain(): string {
    const siteData = (window as any).__XPRESS_SITE_DATA;
    return siteData?.envBaseDomain || '';
}

// Self-hosted installs serve analytics from the store's own origin
// (ANALYTICS_PUBLIC_URL / IP_ADDRESS_PUBLIC_URL); cloud uses subdomains of the base domain.
function getAnalyticsUrl(): string {
    const siteData = (window as any).__XPRESS_SITE_DATA;
    if (siteData?.envAnalyticsUrl) return siteData.envAnalyticsUrl;
    const baseDomain = getBaseDomain();
    return baseDomain ? `https://analytics.${baseDomain}` : '';
}

function getIpAddressUrl(): string {
    const siteData = (window as any).__XPRESS_SITE_DATA;
    if (siteData?.envIpAddressUrl) return siteData.envIpAddressUrl;
    const baseDomain = getBaseDomain();
    return baseDomain ? `https://apex.${baseDomain}/.well-known/ip-address` : '';
}

// Event type definitions
type AnalyticsEvent = {
    type: 'page_view' | 'product_view' | 'page_view_duration' | 'attach_ip' | 'attach_identity' | 'click_button';
    payload: any;
    pathname?: string;
    href?: string;
    timestampInUtc?: number;
}

// Analytics Core Class
export class AnalyticsCore {
    private evId: number = 0;
    public events: { [key: string]: AnalyticsEvent } = {};
    public activated: boolean = false;
    public attachedWebsite: any | null = null;
    private __flushTimer: any = null;
    private __lastTrackedPagePathname: string = '';
    private __pageViewStartTime: number = 0;
    private __pageViewInterval: any = null;

    constructor() {
        this.events = {};
        this.activated = false;
    }

    private async __init(): Promise<void> {
        if (!this.attachedWebsite) {
            return;
        }

        const xpress_sid = document.cookie.split('; ').find(row => row.startsWith('xpress_sid='));

        if (!xpress_sid) {
            try {
                const analyticsUrl = getAnalyticsUrl();
                if (!analyticsUrl) {
                    console.warn('Base domain not available for analytics initialization');
                    return;
                }

                const response = await fetch(`${analyticsUrl}/api/v1/init`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        websiteId: this.attachedWebsite?._id
                    })
                });

                const data = await response.json();

                document.cookie = `xpress_sid=${data.xpress_sid}; path=/`;
            } catch (e) {
                console.error('Error initializing session', e);
            }
        }

        const xpress_org_att = (document.cookie.split('; ').find(row => row.startsWith('xpress_org_att=')))?.split('=')[1];

        if (xpress_org_att !== 'true') {
            try {
                const ipAddressUrl = getIpAddressUrl();
                if (!ipAddressUrl) {
                    console.warn('Base domain not available for IP attachment');
                    return;
                }

                const response = await fetch(ipAddressUrl);
                const data = await response.json();

                document.cookie = `xpress_org_att=true; path=/; max-age=86400`;
                this.pushEvents([
                    {
                        type: 'attach_ip',
                        payload: { ip: data.ip }
                    }
                ]);
            } catch (e) {
                console.error('Error attaching IP', e);
            }
        }
    }

    public async setActivated(activated: boolean): Promise<void> {
        this.activated = activated;

        await (globalThis as any).getTrackerId();

        await this.__init();

        // Setup visibility change listener
        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "hidden") {
                this.handlePageHidden();
            } else if (document.visibilityState === "visible") {
                this.__pageViewStartTime = getUtcTimestamp();
            }
        });

        // Setup page unload listeners
        window.addEventListener("beforeunload", () => this.handlePageHidden());
        window.addEventListener("pagehide", () => this.handlePageHidden());

        // Track initial page view only if not already tracked from head script
        // (If __lastTrackedPagePathname is not set, it means initial page view wasn't tracked)
        if (!this.__lastTrackedPagePathname) {
            this.trackPageView();
        }

        // Setup interval to check for page changes (for client-side navigation)
        this.__pageViewInterval = setInterval(() => {
            this.trackPageView();
        }, 3000);
    }

    public isActivated(): boolean {
        return this.activated;
    }

    public setAttachedWebsite(website: any | null): void {
        this.attachedWebsite = website;
    }

    public pushEvents(evs: AnalyticsEvent[]): void {
        const now = getUtcTimestamp();
        evs.forEach((ev) => {
            ev.timestampInUtc = now;
            ev.pathname = window?.location?.pathname;
            ev.href = window?.location?.href;
            this.events[String(this.evId++)] = ev;
        });

        if (this.__flushTimer) {
            clearTimeout(this.__flushTimer);
        }

        this.__flushTimer = setTimeout(() => {
            this.flushEvents();
        }, 1000);
    }

    public trackPageView(): void {
        if (this.__lastTrackedPagePathname === window.location.pathname) {
            return;
        }

        let timeNow = getUtcTimestamp();

        this.trackPageHide(timeNow);

        this.pushEvents([
            {
                type: "page_view",
                payload: {
                    pathname: window.location.pathname,
                    href: window.location.href
                }
            }
        ]);

        this.__lastTrackedPagePathname = window.location.pathname;
        this.__pageViewStartTime = timeNow;
    }

    // The page may be closing or navigating away: record the time spent and send
    // everything queued now, since the 1s flush timer would never fire.
    private handlePageHidden(): void {
        this.trackPageHide(getUtcTimestamp());
        if (Object.keys(this.events).length === 0) return;
        if (this.__flushTimer) {
            clearTimeout(this.__flushTimer);
            this.__flushTimer = null;
        }
        this.flushEvents({ keepalive: true });
    }

    public trackPageHide(timeNow: number): void {
        if (this.__lastTrackedPagePathname && this.__pageViewStartTime > 0) {
            const duration = timeNow - this.__pageViewStartTime;
            const durationInSeconds = parseInt(String(duration / 1000));
            this.pushEvents([
                {
                    type: "page_view_duration",
                    payload: {
                        pathname: this.__lastTrackedPagePathname,
                        duration: duration,
                        durationInSeconds
                    }
                }
            ]);

            this.__pageViewStartTime = 0;
        }
    }

    public getSessionId(): string | null {
        const xpress_sid = (document.cookie.split('; ').find(row => row.startsWith('xpress_sid=')))?.split('=')[1];
        return xpress_sid || null;
    }

    private __attachedInstagramId: boolean = false;
    private __productViewRecorded: boolean = false;
    public async flushEvents(options: { keepalive?: boolean } = {}): Promise<void> {
        if (!this.attachedWebsite) {
            return;
        }

        // Take the queued events before any await, so overlapping flushes (page
        // hide fires visibilitychange, beforeunload and pagehide) never send one twice.
        const eventsToShip: { [key: string]: AnalyticsEvent } = {};

        for (const evId in this.events) {
            eventsToShip[evId] = this.events[evId];
            delete this.events[evId];
        }

        const _events = Object.values(eventsToShip);

        if (_events.length === 0) {
            return;
        }

        await this.__init();
        if (!this.activated) {
            console.log('Not activated');
            for (const evId in eventsToShip) {
                this.events[evId] = eventsToShip[evId];
            }
            return;
        }

        if (this.__flushTimer) {
            clearTimeout(this.__flushTimer);
        }

        try {
            const analyticsUrl = getAnalyticsUrl();
            if (!analyticsUrl) {
                console.warn('Base domain not available for flushing events');
                // Re-queue events if base domain is not available
                for (const evId in eventsToShip) {
                    this.events[evId] = eventsToShip[evId];
                }
                return;
            }

            if (this.__productViewRecorded === false) {
                this.__productViewRecorded = true;
                if (typeof (globalThis as any)?.__XPRESS_PRODUCT_ID === 'string' && (globalThis as any)?.__XPRESS_PRODUCT_ID) {
                    _events.unshift({
                        type: 'product_view',
                        payload: {
                            productId: (globalThis as any)?.__XPRESS_PRODUCT_ID
                        }
                    });
                }
            }

            const trackerId = globalThis.getTrackerId();

            if (this.__attachedInstagramId === false) {
                const u = new URL(window.location.href);
                let trk = '';
                let eq = '';

                if (u.searchParams.has('trk')) {
                    trk = u.searchParams.get('trk') || '';
                }
                if (u.searchParams.has('eq')) {
                    eq = u.searchParams.get('eq') || '';
                }

                const uniqueKey = `${trk}${eq}`.trim();
                if (trk && eq) {
                    const lastAttachedInstagramId = window.localStorage.getItem('last-attached-instagram-id');
                    if (uniqueKey && lastAttachedInstagramId !== uniqueKey) {
                        _events.unshift({
                            type: 'attach_identity',
                            payload: {
                                trk,
                                eq
                            }
                        });

                        window.localStorage.setItem('last-attached-instagram-id', uniqueKey);
                    }
                }

                this.__attachedInstagramId = true;
            }

            const xpress_sid = (document.cookie.split('; ').find(row => row.startsWith('xpress_sid=')))?.split('=')[1];
            await fetch(`${analyticsUrl}/api/v1/events`, {
                method: 'POST',
                // keepalive lets the request finish after the page is gone. It is sent
                // as text/plain (still JSON) so the cross-origin request needs no CORS
                // preflight, which browsers do not reliably run while a page unloads.
                keepalive: options.keepalive === true,
                body: JSON.stringify({
                    trackerId,
                    sessionId: xpress_sid,
                    items: _events.map((ev) => ({
                        ...ev,
                        payload: {
                            ...ev.payload,
                            siteId: this.attachedWebsite?._id
                        }
                    }))
                }),
                headers: {
                    'Content-Type': options.keepalive === true ? 'text/plain' : 'application/json'
                }
            });
        } catch (e) {
            // A keepalive send happens as the page hides or unloads; the browser can
            // reject it on the page side while the request still goes out, so
            // re-queueing would make the next unload signal send it again.
            if (options.keepalive === true) return;
            // Re-queue events on error
            for (const evId in eventsToShip) {
                this.events[evId] = eventsToShip[evId];
            }
            console.error('Error flushing events', e);
        }
    }

    public destroy(): void {
        if (this.__pageViewInterval) {
            clearInterval(this.__pageViewInterval);
            this.__pageViewInterval = null;
        }
        if (this.__flushTimer) {
            clearTimeout(this.__flushTimer);
            this.__flushTimer = null;
        }
    }
}

// Analytics Manager Class
export class AnalyticsManager {
    public core: AnalyticsCore;
    private clickHandler: ((e: globalThis.Event) => void) | null = null;

    constructor() {
        this.core = new AnalyticsCore();
    }

    public init(): void {
        // Get site data from global variable
        const siteData = (window as any).__XPRESS_SITE_DATA;
        
        if (!siteData || !siteData.siteId || !siteData.site) {
            console.warn('Analytics: Site data not available');
            return;
        }

        // Attach website to analytics core
        this.core.setAttachedWebsite(siteData.site);

        // Setup button click tracking via event delegation
        this.setupClickTracking();

        // Check if initial page view was already tracked in head
        const initialPageView = (window as any).__XPRESS_INITIAL_PAGE_VIEW;
        if (initialPageView) {
            // Track the initial page view immediately (from head script)
            this.core.pushEvents([
                {
                    type: "page_view",
                    payload: {
                        pathname: initialPageView.pathname,
                        href: initialPageView.href
                    },
                    timestampInUtc: initialPageView.timestamp
                }
            ]);
            // Set the last tracked pathname to prevent duplicate
            (this.core as any).__lastTrackedPagePathname = initialPageView.pathname;
            (this.core as any).__pageViewStartTime = initialPageView.timestamp;
            // Clear the initial page view data
            delete (window as any).__XPRESS_INITIAL_PAGE_VIEW;
        }

        // Activate analytics immediately (no delay needed since initial page view is tracked)
        this.core.setActivated(true).catch(err => {
            console.error('Error activating analytics:', err);
        });
    }

    private setupClickTracking(): void {
        // Use event delegation to track clicks on elements with data-analytics-event
        this.clickHandler = (e: globalThis.Event) => {
            const target = e.target as HTMLElement;
            
            // Find the closest element with data-analytics-event attribute
            const trackedElement = target.closest('[data-analytics-event]') as HTMLElement;
            
            if (trackedElement) {
                const eventName = trackedElement.getAttribute('data-analytics-event');
                const from = trackedElement.getAttribute('data-analytics-from') || 'unknown';

                if (eventName) {
                    this.core.pushEvents([
                        {
                            type: 'click_button',
                            payload: {
                                event: eventName,
                                from: from
                            }
                        }
                    ]);
                }
            }
        };

        // Attach click listener to document
        document.addEventListener('click', this.clickHandler);
    }

    public destroy(): void {
        if (this.clickHandler) {
            document.removeEventListener('click', this.clickHandler);
            this.clickHandler = null;
        }
        this.core.destroy();
    }
}

// Singleton instance
let analyticsManager: AnalyticsManager | null = null;

// Initialize analytics
export function initAnalytics(): void {
    if (analyticsManager) {
        return; // Already initialized
    }

    analyticsManager = new AnalyticsManager();
    analyticsManager.init();
}

// Export manager for advanced usage
export function getAnalyticsManager(): AnalyticsManager | null {
    return analyticsManager;
}

