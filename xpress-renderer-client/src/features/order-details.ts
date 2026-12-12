/** Cancellation reasons shown in the order cancel modal (last entry must be "Other"). */
export const ORDER_CANCELLATION_REASONS = [
    { id: 'ordered_by_mistake', label: 'I ordered by mistake' },
    { id: 'found_better_price', label: 'Found a better price elsewhere' },
    { id: 'delivery_too_long', label: 'Delivery is taking too long' },
    { id: 'wrong_item', label: 'Wrong item or quantity' },
    { id: 'no_longer_needed', label: 'No longer need the items' },
    { id: 'other', label: 'Other', requiresDetails: true },
] as const;

export type OrderCancellationReasonId = (typeof ORDER_CANCELLATION_REASONS)[number]['id'];

export interface OrderCancellationPayload {
    reasonId: OrderCancellationReasonId;
    reasonLabel: string;
    otherDetails?: string;
}

export interface OrderCancellationPageState {
    status: string;
    requestedCancellation: boolean;
    cancellationReason?: string;
    cancellationRequestedAt?: string;
    cancelledAt?: string;
}

interface CancelOrderApiResponse {
    success: boolean;
    message: string;
    cancelled?: boolean;
    cancellationRequested?: boolean;
}

const MODAL_ROOT_ID = 'order-cancel-modal-root';

function isOtherReason(
    reason: (typeof ORDER_CANCELLATION_REASONS)[number]
): reason is (typeof ORDER_CANCELLATION_REASONS)[number] & { requiresDetails: true } {
    return 'requiresDetails' in reason && reason.requiresDetails === true;
}

function formatDisplayDateTime(value?: string | null): string | null {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleString('en-US', {
        month: '2-digit',
        day: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
        timeZone: 'Asia/Kolkata',
    });
}

export function renderCancellationStatusHtml(state: OrderCancellationPageState): string {
    const { status, requestedCancellation, cancellationReason, cancellationRequestedAt, cancelledAt } =
        state;

    if (requestedCancellation && status !== 'cancelled') {
        const requestedOn = formatDisplayDateTime(cancellationRequestedAt);
        return `
            <div
                class="bg-amber-50 rounded-lg border border-amber-200 p-4 sm:p-6"
                data-order-cancellation-status="requested"
            >
                <div class="flex items-start gap-3">
                    <div class="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
                        <i class="fas fa-clock text-amber-700 text-sm"></i>
                    </div>
                    <div class="flex-1 min-w-0">
                        <h3 class="text-base font-ibm-plex-sans font-semibold text-amber-900 mb-1">
                            Cancellation requested
                        </h3>
                        <p class="text-sm font-ibm-plex-sans text-amber-800 leading-relaxed">
                            Your cancellation request is pending review by the store.
                            ${cancellationReason ? `Reason: ${escapeHtml(cancellationReason)}` : ''}
                        </p>
                        ${
                            requestedOn
                                ? `<p class="text-xs font-ibm-plex-sans text-amber-700 mt-2">Requested on ${escapeHtml(requestedOn)}</p>`
                                : ''
                        }
                    </div>
                </div>
            </div>
        `;
    }

    if (status === 'cancelled') {
        const cancelledOn = formatDisplayDateTime(cancelledAt);
        return `
            <div
                class="bg-red-50 rounded-lg border border-red-200 p-4 sm:p-6"
                data-order-cancellation-status="cancelled"
            >
                <div class="flex items-start gap-3">
                    <div class="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                        <i class="fas fa-times-circle text-red-700 text-sm"></i>
                    </div>
                    <div class="flex-1 min-w-0">
                        <h3 class="text-base font-ibm-plex-sans font-semibold text-red-900 mb-1">
                            Order cancelled
                        </h3>
                        ${
                            cancellationReason
                                ? `<p class="text-sm font-ibm-plex-sans text-red-800 leading-relaxed">Reason: ${escapeHtml(cancellationReason)}</p>`
                                : ''
                        }
                        ${
                            cancelledOn
                                ? `<p class="text-xs font-ibm-plex-sans text-red-700 mt-2">Cancelled on ${escapeHtml(cancelledOn)}</p>`
                                : ''
                        }
                    </div>
                </div>
            </div>
        `;
    }

    return '';
}

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export class OrderDetailsManager {
    private copyBtn: HTMLElement | null;
    private valueEl: HTMLElement | null;
    private cancelOrderBtn: HTMLButtonElement | null;
    private cancelContext: HTMLElement | null;
    private modalRoot: HTMLElement | null = null;
    private selectedReasonId: OrderCancellationReasonId | null = null;
    private escapeHandler: ((event: KeyboardEvent) => void) | null = null;
    private shouldReloadOnClose = false;

    constructor() {
        this.copyBtn = document.querySelector<HTMLElement>('[data-copy-tracking-id]');
        this.valueEl = document.querySelector<HTMLElement>('[data-tracking-id]');
        this.cancelOrderBtn = document.querySelector<HTMLButtonElement>('[data-cancel-order]');
        this.cancelContext = document.querySelector<HTMLElement>('[data-order-cancel-context]');

        if (this.copyBtn && this.valueEl) {
            this.attachCopyHandlers();
        }

        if (this.cancelOrderBtn) {
            this.attachCancelOrderHandlers();
        }

        this.initCancellationStatusFromPage();
    }

    private initCancellationStatusFromPage(): void {
        const host = document.querySelector<HTMLElement>('[data-order-cancellation-host]');
        if (!host || host.childElementCount > 0) return;

        const state = this.readCancellationPageState();
        if (!state) return;

        const html = renderCancellationStatusHtml(state);
        if (html) {
            host.innerHTML = html;
        }
    }

    private readCancellationPageState(): OrderCancellationPageState | null {
        const el = document.querySelector<HTMLElement>('[data-order-page-state]');
        if (!el) return null;

        try {
            const raw = el.textContent?.trim();
            if (!raw) return null;
            return JSON.parse(raw) as OrderCancellationPageState;
        } catch {
            return null;
        }
    }

    private getCancelContext(): { siteId: string; orderId: string; email?: string; phone?: string } | null {
        const ctx = this.cancelContext || this.cancelOrderBtn?.closest('[data-order-cancel-context]');
        if (!ctx) return null;

        const siteId = ctx.getAttribute('data-site-id')?.trim() || '';
        const orderId = ctx.getAttribute('data-order-id')?.trim() || '';
        const email = ctx.getAttribute('data-order-email')?.trim() || '';
        const phone = ctx.getAttribute('data-order-phone')?.trim() || '';

        if (!siteId || !orderId || (!email && !phone)) return null;
        return email ? { siteId, orderId, email } : { siteId, orderId, phone };
    }

    private attachCopyHandlers(): void {
        if (!this.copyBtn || !this.valueEl) return;

        this.copyBtn.addEventListener('click', async () => {
            const text = (this.valueEl!.textContent || '').trim();
            if (!text) return;
            const ok = await this.copyToClipboard(text);
            if (!ok) return;

            const originalHtml = this.copyBtn!.innerHTML;
            this.copyBtn!.innerHTML = '<i class="fas fa-check text-[11px] text-green-500"></i>';
            (this.copyBtn as HTMLButtonElement).disabled = true;
            setTimeout(() => {
                this.copyBtn!.innerHTML = originalHtml;
                (this.copyBtn as HTMLButtonElement).disabled = false;
            }, 2000);
        });
    }

    private attachCancelOrderHandlers(): void {
        if (!this.cancelOrderBtn) return;

        this.cancelOrderBtn.addEventListener('click', () => {
            this.openCancelModal();
        });
    }

    private buildReasonOptionsHtml(): string {
        return ORDER_CANCELLATION_REASONS.map((reason) => `
            <label
                class="flex items-start gap-3 p-3 rounded-lg border border-gray-200 bg-white cursor-pointer hover:border-gray-300 hover:bg-gray-50 transition-colors has-[:checked]:border-red-300 has-[:checked]:bg-red-50/50"
            >
                <input
                    type="radio"
                    name="order-cancel-reason"
                    value="${reason.id}"
                    class="mt-1 h-4 w-4 text-red-600 border-gray-300 focus:ring-red-500"
                    data-cancel-reason-input
                />
                <span class="text-sm font-ibm-plex-sans text-gray-800 leading-snug">${reason.label}</span>
            </label>
        `).join('');
    }

    private ensureCancelModal(): HTMLElement {
        if (this.modalRoot) {
            return this.modalRoot;
        }

        const root = document.createElement('div');
        root.id = MODAL_ROOT_ID;
        root.className = 'hidden';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-labelledby', 'order-cancel-modal-title');

        root.innerHTML = `
            <div
                class="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6"
                data-cancel-order-modal
            >
                <button
                    type="button"
                    class="absolute inset-0 bg-black/40"
                    data-cancel-order-backdrop
                    aria-label="Close cancel order dialog"
                ></button>

                <div class="relative w-full max-w-md bg-white rounded-xl shadow-xl border border-gray-200 overflow-hidden font-ibm-plex-sans">
                    <div class="flex items-start justify-between gap-4 px-5 pt-5 pb-3 border-b border-gray-100">
                        <div>
                            <h2 id="order-cancel-modal-title" class="text-lg font-semibold text-gray-900">
                                Cancel order
                            </h2>
                            <p class="mt-1 text-sm text-gray-600" data-cancel-order-subtitle>
                                Are you sure you want to cancel this order? Please tell us why.
                            </p>
                        </div>
                        <button
                            type="button"
                            class="flex-shrink-0 p-2 rounded-lg text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition-colors"
                            data-cancel-order-close
                            aria-label="Close"
                        >
                            <i class="fas fa-times text-sm"></i>
                        </button>
                    </div>

                    <div class="px-5 py-4" data-cancel-order-form-wrap>
                        <form class="space-y-4" data-cancel-order-form novalidate>
                            <fieldset>
                                <legend class="sr-only">Cancellation reason</legend>
                                <div class="space-y-2" data-cancel-reason-list>
                                    ${this.buildReasonOptionsHtml()}
                                </div>
                            </fieldset>

                            <div class="hidden space-y-2" data-cancel-order-other-wrap>
                                <label for="order-cancel-other-details" class="block text-sm font-medium text-gray-800">
                                    Please describe your reason <span class="text-red-600">*</span>
                                </label>
                                <textarea
                                    id="order-cancel-other-details"
                                    rows="3"
                                    maxlength="500"
                                    placeholder="Enter your reason for cancellation"
                                    class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-400 resize-y min-h-[88px]"
                                    data-cancel-order-other-input
                                ></textarea>
                            </div>

                            <p class="hidden text-sm text-red-600" data-cancel-order-error role="alert"></p>

                            <div class="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
                                <button
                                    type="button"
                                    class="w-full sm:w-auto px-4 py-2.5 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                                    data-cancel-order-dismiss
                                >
                                    Keep order
                                </button>
                                <button
                                    type="submit"
                                    class="w-full sm:w-auto px-4 py-2.5 rounded-lg bg-red-600 text-sm font-medium text-white hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                    data-cancel-order-confirm
                                >
                                    Confirm cancellation
                                </button>
                            </div>
                        </form>
                    </div>

                    <div class="hidden px-5 py-6 text-center" data-cancel-order-success>
                        <div class="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
                            <i class="fas fa-check text-green-600 text-lg"></i>
                        </div>
                        <p class="text-sm text-gray-700 font-ibm-plex-sans leading-relaxed" data-cancel-order-success-message></p>
                        <button
                            type="button"
                            class="mt-5 w-full px-4 py-2.5 rounded-lg bg-gray-900 text-sm font-medium text-white hover:bg-gray-800 transition-colors"
                            data-cancel-order-success-close
                        >
                            Close
                        </button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(root);
        this.modalRoot = root;
        this.bindCancelModalEvents(root);
        return root;
    }

    private bindCancelModalEvents(root: HTMLElement): void {
        const backdrop = root.querySelector<HTMLButtonElement>('[data-cancel-order-backdrop]');
        const closeBtn = root.querySelector<HTMLButtonElement>('[data-cancel-order-close]');
        const dismissBtn = root.querySelector<HTMLButtonElement>('[data-cancel-order-dismiss]');
        const successCloseBtn = root.querySelector<HTMLButtonElement>('[data-cancel-order-success-close]');
        const form = root.querySelector<HTMLFormElement>('[data-cancel-order-form]');
        const reasonInputs = root.querySelectorAll<HTMLInputElement>('[data-cancel-reason-input]');
        const otherInput = root.querySelector<HTMLTextAreaElement>('[data-cancel-order-other-input]');

        const close = () => this.closeCancelModal();

        backdrop?.addEventListener('click', close);
        closeBtn?.addEventListener('click', close);
        dismissBtn?.addEventListener('click', close);
        successCloseBtn?.addEventListener('click', close);

        reasonInputs.forEach((input) => {
            input.addEventListener('change', () => {
                this.selectedReasonId = input.value as OrderCancellationReasonId;
                this.syncOtherDetailsVisibility(root);
                this.clearCancelModalError(root);
            });
        });

        otherInput?.addEventListener('input', () => {
            this.clearCancelModalError(root);
        });

        form?.addEventListener('submit', (event) => {
            event.preventDefault();
            void this.submitCancellation(root);
        });

        this.escapeHandler = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || root.classList.contains('hidden')) return;
            close();
        };
        document.addEventListener('keydown', this.escapeHandler);
    }

    private async submitCancellation(root: HTMLElement): Promise<void> {
        const payload = this.buildCancellationPayload(root);
        if (!payload) return;

        const context = this.getCancelContext();
        if (!context) {
            this.showCancelModalError(root, 'Unable to cancel this order. Please refresh the page and try again.');
            return;
        }

        const confirmBtn = root.querySelector<HTMLButtonElement>('[data-cancel-order-confirm]');
        const originalLabel = confirmBtn?.textContent || 'Confirm cancellation';
        if (confirmBtn) {
            confirmBtn.disabled = true;
            confirmBtn.textContent = 'Submitting...';
        }

        try {
            const response = await fetch('/store/orders/cancel', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    siteId: context.siteId,
                    orderId: context.orderId,
                    email: context.email,
                    phone: context.phone,
                    reasonId: payload.reasonId,
                    reasonLabel: payload.reasonLabel,
                    otherDetails: payload.otherDetails,
                }),
            });

            const data = (await response.json()) as CancelOrderApiResponse;

            if (!response.ok || !data.success) {
                this.showCancelModalError(
                    root,
                    data.message || 'Something went wrong. Please try again.'
                );
                return;
            }

            this.showCancelModalSuccess(root, data.message);
            this.shouldReloadOnClose = true;
        } catch {
            this.showCancelModalError(root, 'Something went wrong. Please try again.');
        } finally {
            if (confirmBtn) {
                confirmBtn.disabled = false;
                confirmBtn.textContent = originalLabel;
            }
        }
    }

    private showCancelModalSuccess(root: HTMLElement, message: string): void {
        const formWrap = root.querySelector<HTMLElement>('[data-cancel-order-form-wrap]');
        const successWrap = root.querySelector<HTMLElement>('[data-cancel-order-success]');
        const successMessage = root.querySelector<HTMLElement>('[data-cancel-order-success-message]');
        const subtitle = root.querySelector<HTMLElement>('[data-cancel-order-subtitle]');
        const closeBtn = root.querySelector<HTMLButtonElement>('[data-cancel-order-close]');

        formWrap?.classList.add('hidden');
        successWrap?.classList.remove('hidden');
        if (successMessage) successMessage.textContent = message;
        if (subtitle) subtitle.classList.add('hidden');
        closeBtn?.classList.add('hidden');
        this.clearCancelModalError(root);
    }

    private syncOtherDetailsVisibility(root: HTMLElement): void {
        const otherWrap = root.querySelector<HTMLElement>('[data-cancel-order-other-wrap]');
        const otherInput = root.querySelector<HTMLTextAreaElement>('[data-cancel-order-other-input]');
        const reason = ORDER_CANCELLATION_REASONS.find((r) => r.id === this.selectedReasonId);
        const showOther = !!reason && isOtherReason(reason);

        if (!otherWrap || !otherInput) return;

        if (showOther) {
            otherWrap.classList.remove('hidden');
            otherInput.required = true;
        } else {
            otherWrap.classList.add('hidden');
            otherInput.required = false;
            otherInput.value = '';
        }
    }

    private buildCancellationPayload(root: HTMLElement): OrderCancellationPayload | null {
        const selected = root.querySelector<HTMLInputElement>('[data-cancel-reason-input]:checked');
        const otherInput = root.querySelector<HTMLTextAreaElement>('[data-cancel-order-other-input]');

        if (!selected) {
            this.showCancelModalError(root, 'Please select a reason for cancellation.');
            return null;
        }

        const reason = ORDER_CANCELLATION_REASONS.find((r) => r.id === selected.value);
        if (!reason) {
            this.showCancelModalError(root, 'Please select a valid cancellation reason.');
            return null;
        }

        const otherDetails = otherInput?.value.trim() || '';

        if (isOtherReason(reason) && !otherDetails) {
            this.showCancelModalError(root, 'Please enter a reason when selecting Other.');
            otherInput?.focus();
            return null;
        }

        this.clearCancelModalError(root);

        return {
            reasonId: reason.id,
            reasonLabel: reason.label,
            ...(isOtherReason(reason) ? { otherDetails } : {}),
        };
    }

    private showCancelModalError(root: HTMLElement, message: string): void {
        const errorEl = root.querySelector<HTMLElement>('[data-cancel-order-error]');
        if (!errorEl) return;
        errorEl.textContent = message;
        errorEl.classList.remove('hidden');
    }

    private clearCancelModalError(root: HTMLElement): void {
        const errorEl = root.querySelector<HTMLElement>('[data-cancel-order-error]');
        if (!errorEl) return;
        errorEl.textContent = '';
        errorEl.classList.add('hidden');
    }

    private resetCancelModal(root: HTMLElement): void {
        this.selectedReasonId = null;
        this.shouldReloadOnClose = false;

        root.querySelectorAll<HTMLInputElement>('[data-cancel-reason-input]').forEach((input) => {
            input.checked = false;
        });
        const otherInput = root.querySelector<HTMLTextAreaElement>('[data-cancel-order-other-input]');
        if (otherInput) {
            otherInput.value = '';
            otherInput.required = false;
        }
        root.querySelector('[data-cancel-order-other-wrap]')?.classList.add('hidden');
        this.clearCancelModalError(root);

        root.querySelector('[data-cancel-order-form-wrap]')?.classList.remove('hidden');
        root.querySelector('[data-cancel-order-success]')?.classList.add('hidden');
        root.querySelector('[data-cancel-order-subtitle]')?.classList.remove('hidden');
        root.querySelector('[data-cancel-order-close]')?.classList.remove('hidden');
    }

    private openCancelModal(): void {
        const root = this.ensureCancelModal();
        this.resetCancelModal(root);
        root.classList.remove('hidden');
        document.body.style.overflow = 'hidden';

        const firstReason = root.querySelector<HTMLInputElement>('[data-cancel-reason-input]');
        firstReason?.focus();
    }

    private closeCancelModal(): void {
        if (!this.modalRoot) return;

        const reload = this.shouldReloadOnClose;
        this.modalRoot.classList.add('hidden');
        document.body.style.overflow = '';
        this.resetCancelModal(this.modalRoot);

        if (reload) {
            window.location.reload();
        }
    }

    private async copyToClipboard(text: string): Promise<boolean> {
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(text);
                return true;
            }
        } catch (e) {}

        try {
            const textarea = document.createElement('textarea');
            textarea.value = text;
            textarea.style.position = 'fixed';
            textarea.style.opacity = '0';
            document.body.appendChild(textarea);
            textarea.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(textarea);
            return ok;
        } catch (e) {
            return false;
        }
    }
}

export function initOrderDetails(): void {
    if (typeof document === 'undefined') return;
    new OrderDetailsManager();
}
