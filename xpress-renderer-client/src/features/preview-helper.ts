import { io, Socket } from 'socket.io-client';

const PREVIEW_EVENT = 'editor-preview-update';
const SCROLL_EVENT = 'editor-preview-scroll';
const NAVIGATE_EVENT = 'editor-preview-navigate';
export const LIVE_PREVIEW_EVENT = 'xpress:live-preview';
const DEBOUNCE_MS = 300;

function getSiteData(): { siteId?: string; envBaseDomain?: string; envSocketUrl?: string } | null {
    return (window as any).__XPRESS_SITE_DATA || null;
}

function resolveUrl(value: string): string {
    try {
        return new URL(value, window.location.href).href;
    } catch {
        return value;
    }
}

function normalizePreviewPath(path: string): string {
    const p = path.trim() || '/';
    return p.startsWith('/') ? p : `/${p}`;
}

function currentPreviewPath(): string {
    const p = window.location.pathname || '/';
    return p.length > 1 && p.endsWith('/') ? p.replace(/\/+$/, '') : p;
}

function isBundleScript(src: string): boolean {
    return /\/public\/js\/bundle\.js(?:\?|$)/.test(src);
}

function isExecutableScript(script: HTMLScriptElement): boolean {
    const type = (script.getAttribute('type') || '').trim().toLowerCase();
    if (!type || type === 'text/javascript' || type === 'application/javascript') {
        return true;
    }
    return false;
}

function destroySplides(root: Element) {
    root.querySelectorAll('.splide').forEach((el) => {
        const splide = (el as HTMLElement & { splide?: { destroy?: () => void } }).splide;
        if (typeof splide?.destroy === 'function') {
            try {
                splide.destroy();
            } catch {
                // Splide may already be torn down with the previous tree.
            }
        }
    });
}

function scriptKey(script: HTMLScriptElement): string {
    const srcAttr = script.getAttribute('src');
    if (srcAttr) return `src:${resolveUrl(srcAttr)}`;
    return `text:${script.textContent || ''}`;
}

function existingScriptKeys(): Set<string> {
    const keys = new Set<string>();
    document.querySelectorAll('script').forEach((script) => {
        keys.add(scriptKey(script as HTMLScriptElement));
    });
    return keys;
}

function existingStyleTexts(): Set<string> {
    const texts = new Set<string>();
    document.querySelectorAll('style').forEach((style) => {
        const text = style.textContent || '';
        if (text) texts.add(text);
    });
    return texts;
}

function recreateLink(from: HTMLLinkElement): HTMLLinkElement {
    const link = document.createElement('link');
    for (const attr of Array.from(from.attributes)) {
        if (attr.name === 'href') {
            link.setAttribute('href', resolveUrl(attr.value));
        } else {
            link.setAttribute(attr.name, attr.value);
        }
    }
    return link;
}

function loadExternalScript(src: string): Promise<void> {
    return new Promise((resolve) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = () => resolve();
        script.onerror = () => resolve();
        document.body.appendChild(script);
    });
}

function injectInlineScript(text: string) {
    const script = document.createElement('script');
    script.textContent = text;
    document.body.appendChild(script);
}

function syncHtmlStyle(fromDoc: Document) {
    const nextStyle = fromDoc.documentElement.getAttribute('style');
    if (nextStyle) {
        document.documentElement.setAttribute('style', nextStyle);
        return;
    }
    document.documentElement.removeAttribute('style');
}

function upsertMetas(fromDoc: Document) {
    fromDoc.querySelectorAll('meta').forEach((meta) => {
        const name = meta.getAttribute('name');
        const property = meta.getAttribute('property');
        const httpEquiv = meta.getAttribute('http-equiv');
        let selector = '';
        if (name) selector = `meta[name="${CSS.escape(name)}"]`;
        else if (property) selector = `meta[property="${CSS.escape(property)}"]`;
        else if (httpEquiv) selector = `meta[http-equiv="${CSS.escape(httpEquiv)}"]`;
        else return;

        const existing = document.head.querySelector(selector) as HTMLMetaElement | null;
        const content = meta.getAttribute('content') || '';
        if (existing) {
            if (content) existing.setAttribute('content', content);
            return;
        }
        document.head.appendChild(document.importNode(meta, true));
    });
}

function isTemplateStylesheet(link: HTMLLinkElement): boolean {
    const href = link.getAttribute('href');
    if (!href || (link.getAttribute('rel') || '').toLowerCase() !== 'stylesheet') {
        return false;
    }

    try {
        const url = new URL(resolveUrl(href));
        return /\/assets\/sites\/[^/]+\/styles\/[^/]+$/.test(url.pathname);
    } catch {
        return false;
    }
}

function reloadTemplateStylesheet(fromDoc: Document) {
    const next = Array.from(fromDoc.querySelectorAll('link')).find((link) => isTemplateStylesheet(link as HTMLLinkElement)) as HTMLLinkElement | undefined;
    const current = Array.from(document.querySelectorAll('link')).find((link) => isTemplateStylesheet(link as HTMLLinkElement)) as HTMLLinkElement | undefined;
    if (!next || !current) {
        return;
    }

    const href = next.getAttribute('href');
    if (!href) {
        return;
    }

    const busted = new URL(resolveUrl(href));
    busted.searchParams.set('t', String(Date.now()));
    const link = recreateLink(next);
    link.href = busted.href;
    current.replaceWith(link);
}

function addMissingLinks(fromDoc: Document) {
    const existing = new Set<string>();
    document.querySelectorAll('link').forEach((link) => {
        if (isTemplateStylesheet(link as HTMLLinkElement)) return;
        const rel = (link.getAttribute('rel') || '').toLowerCase();
        const href = link.getAttribute('href');
        if (!href) return;
        existing.add(`${rel}|${resolveUrl(href)}`);
    });

    fromDoc.querySelectorAll('link').forEach((link) => {
        if (isTemplateStylesheet(link as HTMLLinkElement)) return;
        const rel = (link.getAttribute('rel') || '').toLowerCase();
        const href = link.getAttribute('href');
        if (!href) return;
        const key = `${rel}|${resolveUrl(href)}`;
        if (existing.has(key)) return;
        existing.add(key);
        document.head.appendChild(recreateLink(link as HTMLLinkElement));
    });
}

function addMissingStyles(fromDoc: Document) {
    const existing = existingStyleTexts();
    fromDoc.querySelectorAll('style').forEach((style) => {
        if (style.closest('#xpress-page-root')) return;
        const text = style.textContent || '';
        if (!text.trim() || existing.has(text)) return;
        existing.add(text);
        document.head.appendChild(document.importNode(style, true));
    });
}

async function addMissingScripts(fromDoc: Document) {
    const existingScripts = existingScriptKeys();
    const externalSrcs: string[] = [];
    const inlineTexts: string[] = [];

    fromDoc.querySelectorAll('script').forEach((node) => {
        const script = node as HTMLScriptElement;
        if (script.closest('#xpress-page-root')) return;
        if (!isExecutableScript(script)) return;

        const srcAttr = script.getAttribute('src');
        if (srcAttr) {
            const src = resolveUrl(srcAttr);
            const key = `src:${src}`;
            if (isBundleScript(src) || existingScripts.has(key)) return;
            existingScripts.add(key);
            externalSrcs.push(src);
            return;
        }

        const text = script.textContent || '';
        const key = `text:${text}`;
        if (!text.trim() || existingScripts.has(key)) return;
        existingScripts.add(key);
        inlineTexts.push(text);
    });

    for (const src of externalSrcs) {
        await loadExternalScript(src);
    }

    for (const text of inlineTexts) {
        injectInlineScript(text);
    }
}

async function syncDocumentChrome(fromDoc: Document) {
    syncHtmlStyle(fromDoc);
    if (fromDoc.title) {
        document.title = fromDoc.title;
    }
    upsertMetas(fromDoc);
    addMissingLinks(fromDoc);
    addMissingStyles(fromDoc);
    await addMissingScripts(fromDoc);
}

function findPreviewBlock(blockId: string): Element | null {
    try {
        return document.querySelector(`[data-xpress-block-id="${CSS.escape(blockId)}"]`);
    } catch {
        return document.querySelector(`[data-xpress-block-id="${blockId}"]`);
    }
}

const PAGE_TOP_TARGET = '__page-top__';
const NUDGE_EVENT = 'editor-preview-nudge';
const FOLLOW_LOCK_EVENT = 'editor-preview-follow-lock';
const NUDGE_TIMEOUT_MS = 400;
const PROGRAMMATIC_SCROLL_MS = 800;
const USER_SCROLL_KEYS = new Set([
    'ArrowUp',
    'ArrowDown',
    'PageUp',
    'PageDown',
    'Home',
    'End',
    ' ',
    'Spacebar',
]);

let programmaticScrollUntil = 0;

function expectProgrammaticScroll(durationMs = PROGRAMMATIC_SCROLL_MS) {
    programmaticScrollUntil = Math.max(programmaticScrollUntil, performance.now() + durationMs);
}

function isProgrammaticScroll() {
    return performance.now() < programmaticScrollUntil;
}

function scrollPreviewToBlock(blockId: string) {
    expectProgrammaticScroll();
    if (!blockId || blockId === PAGE_TOP_TARGET) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
    }
    findPreviewBlock(blockId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function cancelSmoothPreviewScroll() {
    expectProgrammaticScroll(50);
    window.scrollTo(0, window.scrollY);
}

type PreviewChromeStatus = 'connected' | 'reconnecting' | 'disconnected';

function mountPreviewChrome(socket: Socket) {
    document.getElementById('xpress-preview-chrome')?.remove();

    const root = document.createElement('div');
    root.id = 'xpress-preview-chrome';
    root.setAttribute('aria-hidden', 'true');
    Object.assign(root.style, {
        position: 'fixed',
        inset: '0',
        border: '4px solid #E849BD',
        boxSizing: 'border-box',
        pointerEvents: 'none',
        zIndex: '2147483646',
    });

    document.body.appendChild(root);

    const dot = document.getElementById('xpress-preview-status-dot');
    const status = document.getElementById('xpress-preview-status-text');

    const setStatus = (next: PreviewChromeStatus) => {
        if (!dot || !status) return;
        if (next === 'connected') {
            status.textContent = 'Connected';
            status.style.color = '#ffffff';
            dot.style.background = 'rgb(255, 184, 226)';
        } else if (next === 'reconnecting') {
            status.textContent = 'Reconnecting…';
            status.style.color = '#ffffff';
            dot.style.background = '#f59e0b';
        } else {
            status.textContent = 'Disconnected';
            status.style.color = '#ffffff';
            dot.style.background = '#ef4444';
        }
    };

    setStatus(socket.connected ? 'connected' : 'disconnected');
    socket.on('connect', () => setStatus('connected'));
    socket.on('disconnect', () => setStatus('disconnected'));
    socket.on('reconnect_attempt', () => setStatus('reconnecting'));
}

function keepPreviewScreenAwake() {
    if (!navigator.wakeLock) {
        console.log('[xpress preview] Screen wake lock not supported');
        return;
    }

    let sentinel: WakeLockSentinel | null = null;

    const acquire = async () => {
        if (document.visibilityState !== 'visible') return;
        try {
            sentinel = await navigator.wakeLock.request('screen');
            console.log('[xpress preview] Screen wake lock in place');
            sentinel.addEventListener('release', () => {
                sentinel = null;
            });
        } catch (error) {
            console.warn('[xpress preview] Screen wake lock failed', error);
        }
    };

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
            acquire();
        }
    });

    acquire();
}

export function initPreviewHelper(onRefresh: () => void) {
    if (!(window as any).enableLivePreview) {
        return;
    }

    const siteData = getSiteData();
    const siteId = siteData?.siteId;
    const envBaseDomain = siteData?.envBaseDomain;
    if (!siteId || !envBaseDomain) {
        return;
    }

    keepPreviewScreenAwake();

    // Self-hosted installs proxy /socket.io/ through their own ports (SOCKET_PUBLIC_URL).
    const url = siteData?.envSocketUrl || `https://socket.${envBaseDomain}`;
    const socket: Socket = io(url, {
        transports: ['websocket', 'polling'],
        reconnectionDelayMax: 10000,
    });

    const room = `editor-preview:${siteId}`;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    let refreshing = false;
    let pendingScrollBlockId: string | null = null;
    let followLocked = false;

    const emitFollowLock = (locked: boolean) => {
        socket.emit(FOLLOW_LOCK_EVENT, { siteId, locked });
    };

    const setFollowLocked = (locked: boolean) => {
        if (followLocked === locked) return;
        followLocked = locked;
        if (locked) {
            pendingScrollBlockId = null;
        }
        emitFollowLock(locked);
    };

    const lockFollow = () => {
        setFollowLocked(true);
    };

    const requestScrollToBlock = (blockId: string) => {
        if (refreshing || refreshTimer) {
            pendingScrollBlockId = blockId;
        }
        if (!refreshing) {
            scrollPreviewToBlock(blockId);
        }
    };

    const refreshPreview = async () => {
        if (refreshing) return;
        refreshing = true;
        const scrollY = window.scrollY;

        try {
            const response = await fetch(window.location.href, { cache: 'no-store' });
            if (!response.ok) return;

            const html = await response.text();
            const doc = new DOMParser().parseFromString(html, 'text/html');
            const nextRoot = doc.getElementById('xpress-page-root');
            const currentRoot = document.getElementById('xpress-page-root');
            if (!nextRoot || !currentRoot) return;

            await syncDocumentChrome(doc);
            reloadTemplateStylesheet(doc);

            const imported = document.importNode(nextRoot, true);
            customElements.upgrade(imported);
            destroySplides(currentRoot);
            currentRoot.replaceWith(imported);

            document.dispatchEvent(new Event(LIVE_PREVIEW_EVENT));
            onRefresh();
            if (!pendingScrollBlockId) {
                expectProgrammaticScroll(50);
                window.scrollTo(0, scrollY);
            }
        } catch (error) {
            console.error('Live preview refresh failed', error);
        } finally {
            refreshing = false;
            if (pendingScrollBlockId) {
                const blockId = pendingScrollBlockId;
                pendingScrollBlockId = null;
                scrollPreviewToBlock(blockId);
            }
        }
    };

    const scheduleRefresh = () => {
        if (refreshTimer) {
            clearTimeout(refreshTimer);
        }
        refreshTimer = setTimeout(() => {
            refreshTimer = null;
            refreshPreview();
        }, DEBOUNCE_MS);
    };

    socket.on('connect', () => {
        socket.emit('join', { room, role: 'preview' });
    });
    if (socket.connected) {
        socket.emit('join', { room, role: 'preview' });
    }

    mountPreviewChrome(socket);

    socket.on(PREVIEW_EVENT, scheduleRefresh);

    socket.on(SCROLL_EVENT, (data: {
        siteId?: string;
        blockId?: string | null;
        scrollToTop?: boolean;
        follow?: boolean;
    }) => {
        if (data?.siteId !== siteId) return;
        if (data.follow) {
            if (followLocked) return;
        } else {
            setFollowLocked(false);
        }
        if (data.scrollToTop || !data.blockId) {
            requestScrollToBlock(PAGE_TOP_TARGET);
            return;
        }
        requestScrollToBlock(String(data.blockId));
    });

    socket.on(NAVIGATE_EVENT, async (data: { siteId?: string; path?: string }) => {
        if (data?.siteId !== siteId || typeof data.path !== 'string') return;
        const next = normalizePreviewPath(data.path);
        if (next === currentPreviewPath()) {
            scheduleRefresh();
            return;
        }
        const url = new URL(window.location.href);
        url.pathname = next;
        window.history.pushState({}, '', `${url.pathname}${url.search}`);
        setFollowLocked(false);
        await refreshPreview();
        requestScrollToBlock(PAGE_TOP_TARGET);
    });

    let nudgeVelocity = 0;
    let nudgeRaf = 0;
    let lastNudgeTs = 0;
    let nudgeWatchdog: ReturnType<typeof setTimeout> | null = null;

    const stopNudge = () => {
        nudgeVelocity = 0;
        lastNudgeTs = 0;
        if (nudgeRaf) {
            cancelAnimationFrame(nudgeRaf);
            nudgeRaf = 0;
        }
        if (nudgeWatchdog) {
            clearTimeout(nudgeWatchdog);
            nudgeWatchdog = null;
        }
    };

    const startNudgeLoop = () => {
        if (nudgeRaf) return;
        const tick = (ts: number) => {
            if (!nudgeVelocity) {
                nudgeRaf = 0;
                lastNudgeTs = 0;
                return;
            }
            const dt = lastNudgeTs ? (ts - lastNudgeTs) / 1000 : 0;
            lastNudgeTs = ts;
            if (dt > 0 && dt < 0.1) {
                window.scrollBy(0, nudgeVelocity * dt);
            }
            nudgeRaf = requestAnimationFrame(tick);
        };
        lastNudgeTs = 0;
        nudgeRaf = requestAnimationFrame(tick);
    };

    const applyNudge = (velocityY: number) => {
        if (!velocityY) {
            stopNudge();
            return;
        }
        setFollowLocked(true);
        cancelSmoothPreviewScroll();
        nudgeVelocity = velocityY;
        startNudgeLoop();
        if (nudgeWatchdog) {
            clearTimeout(nudgeWatchdog);
        }
        nudgeWatchdog = setTimeout(() => {
            nudgeWatchdog = null;
            stopNudge();
        }, NUDGE_TIMEOUT_MS);
    };

    socket.on(NUDGE_EVENT, (data: { siteId?: string; velocityY?: number }) => {
        if (data?.siteId !== siteId) return;
        applyNudge(Number(data.velocityY) || 0);
    });

    window.addEventListener('wheel', lockFollow, { passive: true });
    window.addEventListener('touchmove', lockFollow, { passive: true });
    window.addEventListener('keydown', (event) => {
        if (USER_SCROLL_KEYS.has(event.key)) lockFollow();
    });
    window.addEventListener('scroll', () => {
        if (isProgrammaticScroll() || nudgeVelocity) return;
        lockFollow();
    }, { passive: true });

    expectProgrammaticScroll(500);
}
