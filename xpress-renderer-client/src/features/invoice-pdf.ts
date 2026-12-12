export class InvoicePdfManager {
    private links: NodeListOf<HTMLAnchorElement>;

    constructor() {
        this.links = document.querySelectorAll<HTMLAnchorElement>('[data-invoice-pdf]');
        if (this.links.length === 0) return;

        this.attachHandlers();
    }

    private attachHandlers(): void {
        this.links.forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const url = link.getAttribute('href');
                if (!url) return;
                this.handleClick(url);
            });
        });
    }

    private showOverlay(): void {
        let overlay = document.querySelector<HTMLDivElement>('#pdf-preparing-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'pdf-preparing-overlay';
            overlay.innerHTML = `
                <div class="fixed inset-0 bg-black/40 flex items-center justify-center z-[60]">
                    <div class="px-6 py-4 rounded-2xl bg-gray-900 text-white flex flex-col items-center gap-3 shadow-xl">
                        <div class="h-8 w-8 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                        <p class="text-sm font-ibm-plex-sans">Preparing PDF...</p>
                    </div>
                </div>
            `;
            document.body.appendChild(overlay);
        } else {
            overlay.style.display = 'block';
        }
    }

    private hideOverlay(): void {
        const overlay = document.querySelector<HTMLDivElement>('#pdf-preparing-overlay');
        if (overlay) {
            overlay.style.display = 'none';
        }
    }

    private async fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const resp = await fetch(url, { method: 'GET', signal: controller.signal });
            return resp;
        } finally {
            clearTimeout(timer);
        }
    }

    private async handleClick(url: string): Promise<void> {
        // Prefetch without fileName so the docs API treats it as inline (no attachment),
        // then open the full URL (with fileName) in a new tab for the actual download/view.
        let prefetchUrl = url;
        try {
            const parsed = new URL(url, window.location.origin);
            // Remove fileName from prefetch to avoid attachment disposition during warmup
            parsed.searchParams.delete('fileName');
            prefetchUrl = parsed.toString();
        } catch {
            // If URL parsing fails, fall back to the original URL
            prefetchUrl = url;
        }

        this.showOverlay();
        try {
            const resp = await this.fetchWithTimeout(prefetchUrl, 30000);

            if (!resp.ok) {
                throw new Error('PDF prepare failed: ' + resp.status);
            }
            window.open(url, '_blank', 'noopener,noreferrer');
        } catch (err) {
            console.error(err);
            alert('Failed to prepare invoice PDF. Please try again.');
        } finally {
            this.hideOverlay();
        }
    }
}

export function initInvoicePdf(): void {
    if (typeof document === 'undefined') return;
    new InvoicePdfManager();
}

