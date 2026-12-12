interface DigitalDownloadLink {
    label: string;
    url: string;
}

interface DigitalDownloadsApiResponse {
    accessible: boolean;
    status: string;
    message: string;
    links: DigitalDownloadLink[];
    error?: string;
}

type MessageVariant = 'pending' | 'unavailable' | 'empty' | 'error';

const MESSAGE_COPY: Record<
    MessageVariant,
    { title: string; iconWrap: string; icon: string }
> = {
    pending: {
        title: 'Waiting for payment',
        iconWrap: 'bg-surface-hover text-amber-500',
        icon: 'fa-clock',
    },
    unavailable: {
        title: 'Downloads unavailable',
        iconWrap: 'bg-surface-hover text-red-500',
        icon: 'fa-ban',
    },
    empty: {
        title: 'Files not ready yet',
        iconWrap: 'bg-surface-hover text-muted',
        icon: 'fa-cloud-download-alt',
    },
    error: {
        title: 'Could not load files',
        iconWrap: 'bg-surface-hover text-red-500',
        icon: 'fa-exclamation-circle',
    },
};

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

class DigitalDownloadsManager {
    private modalRoot: HTMLElement | null = null;

    constructor() {
        document.querySelectorAll<HTMLButtonElement>('[data-digital-download]').forEach((button) => {
            button.addEventListener('click', () => this.openModal(button));
        });
    }

    private ensureModal(): HTMLElement {
        if (this.modalRoot) return this.modalRoot;

        const root = document.createElement('div');
        root.id = 'digital-download-modal-root';
        root.className = 'hidden';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-labelledby', 'digital-download-modal-title');
        root.innerHTML = `
            <div class="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-6">
                <button
                    type="button"
                    class="absolute inset-0 bg-black/50"
                    data-digital-download-backdrop
                    aria-label="Close downloads dialog"
                ></button>
                <div class="relative w-full sm:max-w-md bg-modal-bg rounded-t-2xl sm:rounded-xl border border-border font-ibm-plex-sans max-h-[90vh] flex flex-col overflow-hidden">
                    <div class="sm:hidden flex justify-center pt-2.5">
                        <span class="block w-10 h-1 rounded-full" style="background-color: var(--border-strong);"></span>
                    </div>
                    <div class="flex items-start gap-3 px-5 pt-4 sm:pt-5 pb-4 border-b border-border">
                        <div class="w-11 h-11 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                            <i class="fas fa-cloud-download-alt text-primary"></i>
                        </div>
                        <div class="flex-1 min-w-0 pt-0.5">
                            <h2 id="digital-download-modal-title" class="text-[18px] font-ibm-plex-sans font-medium text-foreground">
                                Downloads
                            </h2>
                            <p class="mt-0.5 text-sm text-muted break-words hidden" data-digital-download-subtitle></p>
                            <p class="mt-1 text-xs text-subtle hidden" data-digital-download-meta></p>
                        </div>
                        <button
                            type="button"
                            class="flex-shrink-0 p-2 -mr-1 rounded-lg text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
                            data-digital-download-close
                            aria-label="Close"
                        >
                            <i class="fas fa-times text-sm"></i>
                        </button>
                    </div>
                    <div class="px-5 py-5 overflow-y-auto flex-1">
                        <div data-digital-download-loading>
                            <div class="flex flex-col items-center justify-center py-10">
                                <div class="h-8 w-8 border-2 rounded-full animate-spin" style="border-color: var(--border); border-top-color: var(--foreground);"></div>
                                <p class="mt-3 text-sm text-muted">Checking your files…</p>
                            </div>
                        </div>
                        <div class="hidden" data-digital-download-message-wrap>
                            <div class="flex items-start gap-3">
                                <div
                                    class="w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0 bg-surface-hover text-muted"
                                    data-digital-download-message-icon
                                >
                                    <i class="fas fa-clock"></i>
                                </div>
                                <div class="flex-1 min-w-0 pt-0.5">
                                    <h3
                                        class="text-[16px] font-ibm-plex-sans font-medium text-foreground mb-1"
                                        data-digital-download-message-title
                                    ></h3>
                                    <p
                                        class="text-sm text-muted leading-relaxed"
                                        data-digital-download-message
                                        role="status"
                                    ></p>
                                </div>
                            </div>
                        </div>
                        <div class="hidden space-y-2" data-digital-download-links></div>
                    </div>
                    <div
                        class="hidden px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 border-t border-border"
                        data-digital-download-footer
                    >
                        <button
                            type="button"
                            class="w-full px-4 py-2.5 rounded-[7px] bg-primary text-white text-sm font-ibm-plex-sans font-medium hover:opacity-90 transition-opacity"
                            data-digital-download-done
                        >
                            Close
                        </button>
                    </div>
                </div>
            </div>
        `;

        const close = () => this.closeModal();
        root.querySelector('[data-digital-download-backdrop]')?.addEventListener('click', close);
        root.querySelector('[data-digital-download-close]')?.addEventListener('click', close);
        root.querySelector('[data-digital-download-done]')?.addEventListener('click', close);
        document.addEventListener('keydown', (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !root.classList.contains('hidden')) close();
        });

        document.body.appendChild(root);
        this.modalRoot = root;
        return root;
    }

    private async openModal(button: HTMLButtonElement): Promise<void> {
        const orderId = button.getAttribute('data-order-id') || '';
        const productId = button.getAttribute('data-product-id') || '';
        const productName = button.getAttribute('data-product-name') || '';
        const optionTitle = button.getAttribute('data-option-title') || '';
        if (!orderId || !productId) return;

        const root = this.ensureModal();
        this.resetModal(root, productName, optionTitle);
        root.classList.remove('hidden');
        document.body.style.overflow = 'hidden';

        try {
            const params = new URLSearchParams({ productId });

            const response = await fetch(
                `/store/orders/${encodeURIComponent(orderId)}/digital-downloads?${params.toString()}`
            );
            const data = (await response.json()) as DigitalDownloadsApiResponse;

            if (!response.ok) {
                this.showMessage(
                    root,
                    'error',
                    data.error || 'Something went wrong. Please try again.'
                );
                return;
            }

            if (!data.accessible) {
                const variant: MessageVariant =
                    data.status === 'cancelled' || data.status === 'refunded'
                        ? 'unavailable'
                        : 'pending';
                this.showMessage(root, variant, data.message);
                return;
            }

            if (!data.links.length) {
                this.showMessage(root, 'empty', data.message);
                return;
            }

            this.showLinks(root, data.links);
        } catch {
            this.showMessage(root, 'error', 'Something went wrong. Please try again.');
        }
    }

    private resetModal(root: HTMLElement, productName: string, optionTitle: string): void {
        const subtitle = root.querySelector<HTMLElement>('[data-digital-download-subtitle]');
        if (subtitle) {
            const text = optionTitle ? `${productName} · ${optionTitle}` : productName;
            subtitle.textContent = text;
            subtitle.classList.toggle('hidden', !text);
        }
        const meta = root.querySelector<HTMLElement>('[data-digital-download-meta]');
        if (meta) {
            meta.textContent = '';
            meta.classList.add('hidden');
        }
        root.querySelector('[data-digital-download-loading]')?.classList.remove('hidden');
        root.querySelector('[data-digital-download-message-wrap]')?.classList.add('hidden');
        root.querySelector('[data-digital-download-links]')?.classList.add('hidden');
        root.querySelector('[data-digital-download-footer]')?.classList.add('hidden');
        const linksEl = root.querySelector<HTMLElement>('[data-digital-download-links]');
        if (linksEl) linksEl.innerHTML = '';
        const done = root.querySelector<HTMLButtonElement>('[data-digital-download-done]');
        if (done) done.textContent = 'Close';
    }

    private showMessage(root: HTMLElement, variant: MessageVariant, message: string): void {
        root.querySelector('[data-digital-download-loading]')?.classList.add('hidden');
        root.querySelector('[data-digital-download-links]')?.classList.add('hidden');
        root.querySelector('[data-digital-download-message-wrap]')?.classList.remove('hidden');
        root.querySelector('[data-digital-download-footer]')?.classList.remove('hidden');

        const copy = MESSAGE_COPY[variant];
        const titleEl = root.querySelector<HTMLElement>('[data-digital-download-message-title]');
        const textEl = root.querySelector<HTMLElement>('[data-digital-download-message]');
        const iconWrap = root.querySelector<HTMLElement>('[data-digital-download-message-icon]');

        if (titleEl) titleEl.textContent = copy.title;
        if (textEl) textEl.textContent = message;
        if (iconWrap) {
            iconWrap.className = `w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0 ${copy.iconWrap}`;
            iconWrap.innerHTML = `<i class="fas ${copy.icon}"></i>`;
        }
    }

    private showLinks(root: HTMLElement, links: DigitalDownloadLink[]): void {
        root.querySelector('[data-digital-download-loading]')?.classList.add('hidden');
        root.querySelector('[data-digital-download-message-wrap]')?.classList.add('hidden');
        root.querySelector('[data-digital-download-links]')?.classList.remove('hidden');
        root.querySelector('[data-digital-download-footer]')?.classList.remove('hidden');

        const meta = root.querySelector<HTMLElement>('[data-digital-download-meta]');
        if (meta) {
            meta.textContent =
                links.length === 1 ? '1 file ready' : `${links.length} files ready`;
            meta.classList.remove('hidden');
        }

        const done = root.querySelector<HTMLButtonElement>('[data-digital-download-done]');
        if (done) done.textContent = 'Done';

        const linksEl = root.querySelector<HTMLElement>('[data-digital-download-links]');
        if (!linksEl) return;

        linksEl.innerHTML = links
            .map(
                (link, index) => `
            <div class="flex items-center gap-3 p-3 rounded-lg border border-border">
                <div class="w-10 h-10 rounded-lg bg-surface-hover text-foreground flex items-center justify-center flex-shrink-0 text-xs font-ibm-plex-sans font-medium">
                    ${index + 1}
                </div>
                <p class="flex-1 min-w-0 text-sm font-ibm-plex-sans font-medium text-foreground break-words leading-snug">
                    ${escapeHtml(link.label)}
                </p>
                <a
                    href="${escapeHtml(link.url)}"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="flex-shrink-0 inline-flex items-center gap-1.5 bg-primary text-white text-sm font-ibm-plex-sans font-medium px-3.5 py-2 rounded-[7px] hover:opacity-90 transition-opacity"
                >
                    Open
                    <i class="fas fa-external-link-alt text-[10px] opacity-90"></i>
                </a>
            </div>
        `
            )
            .join('');
    }

    private closeModal(): void {
        if (!this.modalRoot) return;
        this.modalRoot.classList.add('hidden');
        document.body.style.overflow = '';
    }
}

export function initDigitalDownloads(): void {
    new DigitalDownloadsManager();
}
