/**
 * Combo offer confirmation drawer.
 *
 * Rendered entirely from the client bundle (no EJS). Lists every product in a combo, lets the shopper
 * pick a product option and enter customisation where a product needs it, then adds the anchor product
 * (pdp mode) and applies the offer, or applies the offer to an existing cart line (cart mode).
 *
 * Colors come from the template CSS variables (--background, --foreground, --primary) so the same
 * markup works for the default and dark templates.
 */

const OFFERS_API = '/store/offers/combo';
const CART_ITEMS_API = '/store/cart/items';
const CART_OFFERS_API = '/store/cart/offers';
const CART_CREATE_API = '/store/cart';

export type ComboOfferDetailProduct = {
    productId: string;
    name: string;
    imageUrl: string | null;
    priceLabel: string;
    compareAtLabel: string | null;
    hasProductOptions: boolean;
    productOptionTitle: string;
    productOptions: Array<{ slug: string; title: string; inStock: boolean; stock: number }>;
    isCustomisable: boolean;
    customisationRequired: boolean;
    customisationLabel: string;
    isDigital: boolean;
};

export type ComboOfferDetail = {
    _id: string;
    name: string;
    comboPriceLabel: string;
    customerPaysLabel: string | null;
    originalPriceLabel: string;
    saveLabel: string | null;
    showEndCountdown: boolean;
    endsAt: string | null;
    products: ComboOfferDetailProduct[];
};

export type ComboOfferModalOptions = {
    offerId: string;
    /** Product the offer is anchored on: the PDP product, or the cart line's product. */
    productId: string;
    mode: 'pdp' | 'cart';
    /** cart mode: the plain line the offer attaches to. */
    cartItemId?: string;
    /** Extras already on the anchor line (cart mode) or the current PDP selection (pdp mode). */
    anchorExtras?: Record<string, unknown>;
    onApplied?: (cart: any) => void;
};

type LineState = {
    product: ComboOfferDetailProduct;
    locked: boolean;
    optionSlug: string;
    customisation: string;
};

const offersCache = new Map<string, Promise<ComboOfferDetail[]>>();

/** Fetch the combo offers for a product once per page load. */
export function fetchComboOffers(productId: string): Promise<ComboOfferDetail[]> {
    if (!productId) return Promise.resolve([]);
    let pending = offersCache.get(productId);
    if (!pending) {
        pending = fetch(`${OFFERS_API}?productId=${encodeURIComponent(productId)}`, { credentials: 'include' })
            .then(async (response) => {
                if (!response.ok) throw new Error('Failed to load offers');
                const data = await response.json();
                return Array.isArray(data?.offers) ? data.offers as ComboOfferDetail[] : [];
            })
            .catch((error) => {
                offersCache.delete(productId);
                throw error;
            });
        offersCache.set(productId, pending);
    }
    return pending;
}

export function clearComboOffersCache(): void {
    offersCache.clear();
}

function getCartIdFromCookie(): string | null {
    const match = document.cookie.match(/cartId=([^;]+)/);
    return match ? match[1] : null;
}

function stableExtrasKey(value: unknown): string {
    const extras = value && typeof value === 'object' ? value as Record<string, unknown> : {};
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(extras).sort()) sorted[key] = extras[key];
    return JSON.stringify(sorted);
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

const STYLE_ID = 'combo-offer-modal-styles';

function ensureStyles(): void {
    let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!style) {
        style = document.createElement('style');
        style.id = STYLE_ID;
        document.head.appendChild(style);
    }
    style.textContent = `
[data-combo-modal] { position: fixed; inset: 0; z-index: 10000; display: flex; align-items: stretch; justify-content: flex-end; }
[data-combo-modal-backdrop] { position: absolute; inset: 0; background: rgba(0,0,0,0.5); backdrop-filter: blur(2px); opacity: 0; transition: opacity 300ms ease; }
[data-combo-modal].is-open [data-combo-modal-backdrop] { opacity: 1; }
[data-combo-modal-panel] { position: relative; width: min(100%, 560px); height: 100%; max-height: 100dvh; display: flex; flex-direction: column; overflow: hidden; border-radius: 0; background: var(--background, #fff); color: var(--foreground, #171717); box-shadow: 0 20px 50px rgba(0,0,0,0.3); border: 1px solid color-mix(in srgb, var(--foreground, #171717) 12%, transparent); transform: translateX(100%); transition: transform 300ms ease-out; }
[data-combo-modal].is-open [data-combo-modal-panel] { transform: translateX(0); }
[data-combo-modal-head] { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 20px; border-bottom: 1px solid color-mix(in srgb, var(--foreground, #171717) 10%, transparent); }
[data-combo-modal-body] { overflow-y: auto; padding: 16px 20px 12px; flex: 1 1 auto; }
@media (max-width: 639px) {
  [data-combo-modal-body] { padding: 16px 12px 100px; }
}
[data-combo-modal-foot] { padding: 12px 20px 16px; border-top: 1px solid color-mix(in srgb, var(--foreground, #171717) 10%, transparent); display: flex; flex-direction: column; gap: 10px; }
[data-combo-modal] .cm-offer {
  position: relative;
  overflow: visible;
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 10px;
  padding: 16px 12px 12px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--primary, #111111) 8%, var(--background, #fff));
  border: 1px dashed color-mix(in srgb, var(--primary, #111111) 35%, var(--background, #fff));
}
[data-combo-modal] .cm-offer [data-combo-offer-ribbon] {
  position: absolute;
  top: -9px;
  left: 3px;
  z-index: 2;
  display: block;
  width: 96px;
  height: 18px;
  pointer-events: none;
}
[data-combo-modal] .cm-offer [data-combo-offer-ribbon] svg {
  display: block;
  width: 100%;
  height: 100%;
}
[data-combo-modal] .cm-offer [data-combo-offer-ribbon-label] {
  position: absolute;
  top: 0;
  left: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 86px;
  height: 18px;
  padding: 2px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  color: #ffffff;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  font-family: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  text-align: center;
  white-space: nowrap;
}
[data-combo-modal] .cm-countdown {
  position: absolute;
  top: -11px;
  right: 10px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 22px;
  padding: 0 6px;
  border-radius: 6px;
  background: var(--primary, #111111);
  color: #fff;
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  font-size: 10px;
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
}
[data-combo-modal] .cm-countdown svg { display: block; width: 12px; height: 12px; flex-shrink: 0; }
[data-combo-modal] .cm-countdown .countdown-timer { box-shadow: 0 1px 0 0 #fff; color: #fff; font-size: inherit; }
[data-combo-modal] .cm-countdown .countdown-timer .countdown-timer__label { display: none; }
[data-combo-modal] .cm-countdown .countdown-timer .countdown-timer__value,
[data-combo-modal] .cm-countdown .countdown-timer .countdown-timer__sep { color: #fff !important; font-size: 10px; font-weight: 600; }
[data-combo-modal] .cm-countdown:has(countdown-timer[aria-hidden="true"]) { display: none !important; }
[data-combo-modal] .cm-offer-title { font-family: "IBM Plex Sans", sans-serif; font-size: 16px; font-weight: 400; line-height: 1.35; margin: 0; }
[data-combo-modal] .cm-offer-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 4px; font-size: 12px; }
[data-combo-modal] .cm-offer-meta .cm-strike { margin-left: 0; opacity: 0.55; font-size: 12px; }
[data-combo-modal] .cm-offer-save { color: var(--primary, #111111); }
[data-combo-modal] .cm-offer-pays { font-size: 12px; opacity: 0.7; margin-top: 2px; }
[data-combo-modal] .cm-products { display: flex; flex-direction: column; gap: 10px; }
[data-combo-modal] .cm-row {
  padding: 12px;
  border-radius: 8px;
  background: var(--background, #fff);
  border: 1px solid color-mix(in srgb, var(--foreground, #171717) 12%, transparent);
}
[data-combo-modal] .cm-row-main { display: flex; gap: 12px; align-items: flex-start; }
[data-combo-modal] .cm-photo { width: 56px; height: 56px; flex: 0 0 56px; border-radius: 8px; overflow: hidden; display: flex; align-items: center; justify-content: center; background: color-mix(in srgb, var(--foreground, #171717) 6%, transparent); border: 1px solid #D9D9D9; }
[data-combo-modal] .cm-photo img { width: 100%; height: 100%; object-fit: cover; }
[data-combo-modal] .cm-photo svg { width: 24px; height: 24px; opacity: 0.4; }
[data-combo-modal] .cm-name { font-family: Inter, sans-serif; font-size: 12px; font-weight: 500; line-height: 1.35; }
[data-combo-modal] .cm-name-prefix { font-weight: 700; }
[data-combo-modal] .cm-price { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; font-family: Inter, sans-serif; font-size: 13px; margin-top: 4px; }
[data-combo-modal] .cm-price-current { font-weight: 700; color: var(--primary, #111111); }
[data-combo-modal] .cm-price-off { font-weight: 700; color: inherit; }
[data-combo-modal] .cm-label { font-family: 'IBM Plex Sans', sans-serif; font-size: 12px; font-weight: 600; margin: 8px 0 6px; text-transform: uppercase; letter-spacing: 0.02em; opacity: 0.85; }
[data-combo-modal] .cm-pills { display: flex; flex-wrap: wrap; gap: 8px; }
[data-combo-modal] .cm-pill { font-family: 'IBM Plex Sans', sans-serif; font-size: 13px; font-weight: 500; padding: 7px 12px; border-radius: 4px; border: 1px solid color-mix(in srgb, var(--foreground, #171717) 20%, transparent); background: transparent; color: inherit; cursor: pointer; }
[data-combo-modal] .cm-pill[aria-pressed="true"] { border-color: var(--foreground, #171717); box-shadow: inset 0 0 0 1px var(--foreground, #171717); }
[data-combo-modal] .cm-pill:disabled { opacity: 0.45; cursor: not-allowed; text-decoration: line-through; }
[data-combo-modal] .cm-static { font-family: Inter, sans-serif; font-size: 13px; opacity: 0.8; }
[data-combo-modal] textarea.cm-text { width: 100%; min-height: 72px; resize: vertical; font-family: Inter, sans-serif; font-size: 13px; padding: 10px 12px; border-radius: 8px; border: 1px solid color-mix(in srgb, var(--foreground, #171717) 20%, transparent); background: transparent; color: inherit; }
[data-combo-modal] textarea.cm-text:focus { outline: 2px solid var(--foreground, #171717); outline-offset: 0; }
[data-combo-modal] .cm-required { color: #DC2626; margin-left: 3px; }
[data-combo-modal] .cm-error { font-family: 'IBM Plex Sans', sans-serif; font-size: 12px; color: #DC2626; min-height: 0; }
[data-combo-modal] .cm-error:empty { display: none; }
[data-combo-modal] .cm-strike { font-size: 13px; opacity: 0.55; text-decoration: line-through; }
[data-combo-modal] .cm-actions { display: flex; gap: 10px; }
[data-combo-modal] .cm-btn { flex: 1; height: 44px; border-radius: 8px; font-family: 'IBM Plex Sans', ui-sans-serif, system-ui, sans-serif; font-size: 14px; font-weight: 500; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
[data-combo-modal] .cm-btn-secondary { background: transparent; color: inherit; border: 1px solid color-mix(in srgb, var(--foreground, #171717) 25%, transparent); }
[data-combo-modal] .cm-btn-primary { background: var(--primary, #111); color: #fff; border: 1px solid var(--primary, #111); }
[data-combo-modal] .cm-btn [data-cm-confirm-label] { font-family: inherit; font-weight: 500; }
[data-combo-modal] .cm-btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
[data-combo-modal] .cm-btn-primary svg { display: block; width: 14px; height: 18px; flex-shrink: 0; }
[data-combo-modal] .cm-close { display: inline-flex; align-items: center; justify-content: center; padding: 0; margin: 0; border: 0; border-radius: 0; background: transparent; color: inherit; cursor: pointer; font-size: 28px; line-height: 1; flex: 0 0 auto; }
[data-combo-modal] .cm-spinner { width: 20px; height: 20px; border: 2px solid currentColor; border-top-color: transparent; border-radius: 50%; animation: cm-spin 0.8s linear infinite; margin: 32px auto; opacity: 0.7; }
@keyframes cm-spin { to { transform: rotate(360deg); } }
/* Hide Tawk.to bubble while the combo sider is open (Tawk z-index sits above this drawer). */
body[data-hide-chat-widget] iframe[title="Chat widget"] {
  visibility: hidden !important;
  pointer-events: none !important;
}
`;
}

function parseRupeeAmount(label: string | null): number | null {
    if (!label) return null;
    const match = label.replace(/,/g, '').match(/(\d+(?:\.\d+)?)/);
    if (!match) return null;
    const value = Number(match[1]);
    return Number.isFinite(value) ? value : null;
}

function discountOffLabel(compareAtLabel: string | null, priceLabel: string): string | null {
    const base = parseRupeeAmount(compareAtLabel);
    const price = parseRupeeAmount(priceLabel);
    if (base == null || price == null || !(base > price)) return null;
    return `${Math.round(((base - price) / base) * 100)}% OFF`;
}

const BAG_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>';

export class ComboOfferModal {
    private root: HTMLElement | null = null;
    private body: HTMLElement | null = null;
    private errorEl: HTMLElement | null = null;
    private confirmBtn: HTMLButtonElement | null = null;
    private offer: ComboOfferDetail | null = null;
    private lines: LineState[] = [];
    private busy = false;
    private closing = false;
    private keyHandler = (event: KeyboardEvent) => {
        if (event.key === 'Escape' && !this.busy) this.dismiss();
    };

    constructor(private options: ComboOfferModalOptions) {}

    async open(): Promise<void> {
        ensureStyles();
        this.render();
        try {
            const offers = await fetchComboOffers(this.options.productId);
            const offer = offers.find((entry) => entry._id === this.options.offerId) ?? null;
            if (!offer) throw new Error('This offer is no longer available');
            this.offer = offer;
            this.lines = offer.products.map((product) => this.initialLineState(product));
            this.renderOffer();
        } catch (error) {
            this.renderLoadError(error instanceof Error ? error.message : 'Could not load this offer');
        }
    }

    close(): void {
        document.removeEventListener('keydown', this.keyHandler);
        this.root?.remove();
        this.root = null;
        document.body.style.removeProperty('overflow');
        document.body.removeAttribute('data-hide-chat-widget');
    }

    /** Slide the drawer out, then remove it. */
    private dismiss(): void {
        if (!this.root || this.closing) return;
        this.closing = true;
        this.root.classList.remove('is-open');
        window.setTimeout(() => this.close(), 320);
    }

    private initialLineState(product: ComboOfferDetailProduct): LineState {
        const isAnchor = product.productId === this.options.productId;
        const anchorExtras = this.options.anchorExtras ?? {};
        const locked = isAnchor && this.options.mode === 'cart';
        const optionSlug = isAnchor && typeof anchorExtras.optionSlug === 'string' ? anchorExtras.optionSlug : '';
        const customisation = isAnchor && typeof anchorExtras.customisation === 'string' ? anchorExtras.customisation : '';
        return { product, locked, optionSlug, customisation };
    }

    private render(): void {
        this.close();
        const root = el('div');
        root.setAttribute('data-combo-modal', '');
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');

        const backdrop = el('div');
        backdrop.setAttribute('data-combo-modal-backdrop', '');
        backdrop.addEventListener('click', () => { if (!this.busy) this.dismiss(); });

        const panel = el('div');
        panel.setAttribute('data-combo-modal-panel', '');

        const head = el('div');
        head.setAttribute('data-combo-modal-head', '');
        const title = el('h2', 'font-urbanist', 'Special Combo Offer');
        title.style.cssText = 'font-size:18px;font-weight:700;line-height:1.3;margin:0;';
        title.setAttribute('data-combo-modal-title', '');
        const close = el('button', 'cm-close', '×');
        close.type = 'button';
        close.setAttribute('aria-label', 'Close');
        close.addEventListener('click', () => { if (!this.busy) this.dismiss(); });
        head.append(title, close);

        const body = el('div');
        body.setAttribute('data-combo-modal-body', '');
        body.appendChild(el('div', 'cm-spinner'));

        const foot = el('div');
        foot.setAttribute('data-combo-modal-foot', '');
        foot.style.display = 'none';

        panel.append(head, body, foot);
        root.append(backdrop, panel);
        document.body.appendChild(root);
        document.body.style.overflow = 'hidden';
        document.body.setAttribute('data-hide-chat-widget', '');
        document.addEventListener('keydown', this.keyHandler);

        this.root = root;
        this.body = body;
        requestAnimationFrame(() => {
            requestAnimationFrame(() => root.classList.add('is-open'));
        });
    }

    private renderLoadError(message: string): void {
        if (!this.body) return;
        this.body.innerHTML = '';
        const error = el('p', 'cm-error', message);
        error.style.padding = '24px 0';
        this.body.appendChild(error);
    }

    private renderOffer(): void {
        if (!this.root || !this.body || !this.offer) return;
        const offer = this.offer;

        this.root.querySelector('[data-combo-modal-title]')!.textContent = offer.name;

        this.body.innerHTML = '';
        const card = el('div', 'cm-offer');
        const ribbon = el('span');
        ribbon.setAttribute('data-combo-offer-ribbon', '');
        const gradId = `comboOfferRibbonGrad-modal-${offer._id}`;
        ribbon.innerHTML = `<svg viewBox="0 0 102 26" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><linearGradient id="${gradId}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000000" /><stop offset="1" stop-color="var(--primary, #111111)" /></linearGradient></defs><path d="M5,0 H102 L90,13 L102,26 H5 Q0,26 0,21 V5 Q0,0 5,0 Z" fill="url(#${gradId})" /></svg>`;
        const ribbonLabel = el('span', 'font-ibm-plex-sans font-semibold', 'Combo Offer');
        ribbonLabel.setAttribute('data-combo-offer-ribbon-label', '');
        ribbon.appendChild(ribbonLabel);
        card.appendChild(ribbon);

        if (offer.showEndCountdown && offer.endsAt) {
            const countdown = el('div', 'cm-countdown');
            countdown.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2h4"/><path d="M12 2v2"/><circle cx="12" cy="14" r="7"/><path d="M12 11v3l2 1"/></svg>';
            countdown.appendChild(document.createTextNode('Offer ends in: '));
            const timer = document.createElement('countdown-timer');
            timer.className = 'countdown-timer';
            timer.setAttribute('compact', '');
            timer.setAttribute('end-date', offer.endsAt);
            countdown.appendChild(timer);
            card.appendChild(countdown);
        }

        const headline = el('div');
        const buyAll = el('p', 'cm-offer-title');
        buyAll.append(
            document.createTextNode(`Buy all ${offer.products.length} for `),
            el('strong', 'font-inter font-semibold', offer.comboPriceLabel),
        );
        headline.appendChild(buyAll);
        if (offer.originalPriceLabel || offer.saveLabel) {
            const meta = el('div', 'cm-offer-meta font-inter');
            if (offer.originalPriceLabel) meta.appendChild(el('span', 'cm-strike', offer.originalPriceLabel));
            if (offer.saveLabel) meta.appendChild(el('span', 'cm-offer-save font-semibold', `Save ${offer.saveLabel}`));
            headline.appendChild(meta);
        }
        if (offer.customerPaysLabel) {
            headline.appendChild(el('div', 'cm-offer-pays font-inter', offer.customerPaysLabel));
        }
        card.appendChild(headline);

        const products = el('div', 'cm-products');
        for (const line of this.lines) products.appendChild(this.renderLine(line));
        card.appendChild(products);
        this.body.appendChild(card);

        const foot = this.root.querySelector('[data-combo-modal-foot]') as HTMLElement;
        foot.innerHTML = '';
        foot.style.display = '';

        const error = el('div', 'cm-error');
        error.setAttribute('role', 'alert');

        const actions = el('div', 'cm-actions');
        const cancel = el('button', 'cm-btn cm-btn-secondary', 'Cancel');
        cancel.type = 'button';
        cancel.addEventListener('click', () => { if (!this.busy) this.dismiss(); });
        const confirm = el('button', 'cm-btn cm-btn-primary') as HTMLButtonElement;
        confirm.type = 'button';
        confirm.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16.218 20.6" aria-hidden="true"><g transform="translate(0.801 0.8)"><path d="M18.633,21.722H6.136a1.056,1.056,0,0,1-1.056-1.14l.9-11.611A1.056,1.056,0,0,1,7.033,8h10.7a1.056,1.056,0,0,1,1.056.971l.9,11.611a1.056,1.056,0,0,1-1.056,1.14Z" transform="translate(-5.077 -2.722)" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"/><path d="M9,11.444V6.167A3.167,3.167,0,0,1,12.167,3h0a3.167,3.167,0,0,1,3.167,3.167v5.278" transform="translate(-4.859 -3)" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"/></g></svg><span data-cm-confirm-label></span>`;
        this.setConfirmLabel(this.confirmLabel(), confirm);
        confirm.addEventListener('click', () => { void this.confirm(); });
        actions.append(cancel, confirm);

        foot.append(error, actions);
        this.errorEl = error;
        this.confirmBtn = confirm;
        this.refreshValidity();
    }

    private confirmLabel(): string {
        const count = this.offer?.products.length ?? 0;
        if (this.options.mode === 'cart') {
            const more = Math.max(0, count - 1);
            return more === 1 ? 'Add 1 more' : `Add ${more} more`;
        }
        return `Add all ${count}`;
    }

    private setConfirmLabel(text: string, btn: HTMLButtonElement | null = this.confirmBtn): void {
        const label = btn?.querySelector('[data-cm-confirm-label]');
        if (label) label.textContent = text;
    }

    private renderLine(line: LineState): HTMLElement {
        const { product } = line;
        const row = el('div', 'cm-row');

        const main = el('div', 'cm-row-main');
        const photo = el('div', 'cm-photo');
        if (product.imageUrl) {
            const img = el('img');
            img.src = product.imageUrl;
            img.alt = product.name;
            img.loading = 'lazy';
            photo.appendChild(img);
        } else {
            photo.innerHTML = BAG_SVG;
        }

        const info = el('div');
        info.style.cssText = 'flex:1 1 auto;min-width:0;';
        const name = el('div', 'cm-name');
        if (line.locked) {
            name.append(el('span', 'cm-name-prefix', 'In cart: '), product.name);
        } else if (product.productId === this.options.productId) {
            name.append(el('span', 'cm-name-prefix', 'This item: '), product.name);
        } else {
            name.textContent = product.name;
        }
        const price = el('div', 'cm-price');
        if (product.compareAtLabel) {
            price.appendChild(el('span', 'cm-strike', product.compareAtLabel));
        }
        price.appendChild(el('span', 'cm-price-current', product.priceLabel));
        const off = discountOffLabel(product.compareAtLabel, product.priceLabel);
        if (off) price.appendChild(el('span', 'cm-price-off', off));
        info.append(name, price);

        if (product.hasProductOptions) {
            const label = el('div', 'cm-label', product.productOptionTitle);
            if (!line.locked) label.appendChild(el('span', 'cm-required', '*'));
            info.appendChild(label);
            if (line.locked) {
                const chosen = product.productOptions.find((opt) => opt.slug === line.optionSlug);
                info.appendChild(el('div', 'cm-static', chosen?.title || line.optionSlug || 'Not selected'));
            } else {
                const pills = el('div', 'cm-pills');
                for (const option of product.productOptions) {
                    const pill = el('button', 'cm-pill', option.title || option.slug);
                    pill.type = 'button';
                    pill.disabled = !option.inStock;
                    pill.setAttribute('aria-pressed', option.slug === line.optionSlug ? 'true' : 'false');
                    pill.addEventListener('click', () => {
                        line.optionSlug = option.slug;
                        pills.querySelectorAll('.cm-pill').forEach((node) => {
                            node.setAttribute('aria-pressed', node === pill ? 'true' : 'false');
                        });
                        this.refreshValidity();
                    });
                    pills.appendChild(pill);
                }
                info.appendChild(pills);
            }
        }

        if (product.isCustomisable) {
            const label = el('div', 'cm-label', product.customisationLabel);
            if (product.customisationRequired && !line.locked) label.appendChild(el('span', 'cm-required', '*'));
            info.appendChild(label);
            if (line.locked) {
                info.appendChild(el('div', 'cm-static', line.customisation ? `"${line.customisation}"` : 'None'));
            } else {
                const text = el('textarea', 'cm-text');
                text.placeholder = product.customisationRequired ? 'Required' : 'Optional';
                text.value = line.customisation;
                text.addEventListener('input', () => {
                    line.customisation = text.value;
                    this.refreshValidity();
                });
                info.appendChild(text);
            }
        }

        main.append(photo, info);
        row.appendChild(main);
        return row;
    }

    /** Mirrors the server rules so the confirm button only enables when every line is complete. */
    private firstValidationError(): string | null {
        for (const line of this.lines) {
            if (line.locked) continue;
            const { product } = line;
            if (product.hasProductOptions && !line.optionSlug) {
                return `Select a ${product.productOptionTitle.toLowerCase()} for ${product.name}`;
            }
            if (product.customisationRequired && !line.customisation.trim()) {
                return `Enter ${product.customisationLabel.toLowerCase()} for ${product.name}`;
            }
        }
        return null;
    }

    private refreshValidity(): void {
        if (!this.confirmBtn) return;
        this.confirmBtn.disabled = this.busy || this.firstValidationError() !== null;
    }

    private showError(message: string): void {
        if (this.errorEl) this.errorEl.textContent = message;
    }

    private extrasFor(line: LineState): Record<string, unknown> {
        const extras: Record<string, unknown> = {};
        const { product } = line;
        if (product.hasProductOptions && line.optionSlug) {
            const option = product.productOptions.find((opt) => opt.slug === line.optionSlug);
            extras.optionSlug = line.optionSlug;
            extras[product.productOptionTitle] = option?.title || line.optionSlug;
        }
        if (product.isCustomisable && line.customisation.trim()) {
            extras.customisation = line.customisation.trim();
        }
        return extras;
    }

    private async confirm(): Promise<void> {
        if (this.busy || !this.offer) return;
        const validation = this.firstValidationError();
        if (validation) {
            this.showError(validation);
            return;
        }

        this.busy = true;
        this.showError('');
        const originalLabel = this.confirmLabel();
        if (this.confirmBtn) {
            this.confirmBtn.disabled = true;
            this.setConfirmLabel('Adding…');
        }

        try {
            let cartId = getCartIdFromCookie();
            if (!cartId) {
                const created = await fetch(CART_CREATE_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include' });
                if (!created.ok) throw new Error('Could not start a cart');
                cartId = (await created.json()).cartId;
            }

            const cartResponse = await fetch(`${CART_CREATE_API}?cartId=${encodeURIComponent(cartId)}&noDeliveryFee=true`, {
                credentials: 'include',
            });
            if (!cartResponse.ok) throw new Error('Could not load cart');
            const cart = (await cartResponse.json()).cart;
            const existing = (cart?.offersApplied || []).find(
                (entry: any) => entry.offerId === this.offer!._id && entry.type === 'combo',
            );
            if (existing?.id) {
                const members = (cart.items || []).filter(
                    (item: any) => item.appliedOfferId === existing.id,
                );
                const member = members[0];
                if (!member) throw new Error('Item not found in cart');
                const currentQty = members.reduce(
                    (min: number, item: any) => Math.min(min, Number(item.quantity) || 1),
                    Number.POSITIVE_INFINITY,
                );
                const updateResponse = await fetch(CART_ITEMS_API, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({
                        cartId,
                        productId: member.productId,
                        quantity: currentQty + 1,
                        extras: member.extras && Object.keys(member.extras).length > 0 ? member.extras : undefined,
                        appliedOfferId: existing.id,
                    }),
                });
                if (!updateResponse.ok) {
                    const failed = await updateResponse.json().catch(() => ({}));
                    throw new Error(failed.message || failed.error || 'Could not update this offer');
                }
                const updated = await updateResponse.json();
                this.busy = false;
                this.dismiss();
                this.options.onApplied?.(updated.cart);
                document.dispatchEvent(new CustomEvent('cart-updated', { bubbles: true }));
                return;
            }

            let cartItemId = this.options.cartItemId ?? '';
            const anchor = this.lines.find((line) => line.product.productId === this.options.productId);

            if (this.options.mode === 'pdp') {
                if (!anchor) throw new Error('This product is not part of the offer');
                const anchorExtras = this.extrasFor(anchor);
                const addResponse = await fetch(CART_ITEMS_API, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({
                        cartId,
                        productId: anchor.product.productId,
                        quantity: 1,
                        extras: Object.keys(anchorExtras).length > 0 ? anchorExtras : undefined,
                        ignoreMinPurchaseQty: true,
                    }),
                });
                if (!addResponse.ok) {
                    const failed = await addResponse.json().catch(() => ({}));
                    throw new Error(failed.message || failed.error || 'Could not add this product');
                }
                const added = await addResponse.json();
                const key = stableExtrasKey(anchorExtras);
                const plainLine = (added.cart?.items || []).find((item: any) =>
                    item.productId === anchor.product.productId
                    && !item.appliedOfferId
                    && stableExtrasKey(item.extras) === key);
                if (!plainLine?.id) throw new Error('Could not find the item in your cart');
                cartItemId = plainLine.id;
            }

            if (!cartItemId) throw new Error('Cart item not found');

            const lines = this.lines
                .filter((line) => line.product.productId !== this.options.productId)
                .map((line) => ({ productId: line.product.productId, extras: this.extrasFor(line) }));

            const applyResponse = await fetch(CART_OFFERS_API, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ cartId, cartItemId, offerId: this.offer._id, lines }),
            });
            if (!applyResponse.ok) {
                const failed = await applyResponse.json().catch(() => ({}));
                throw new Error(failed.message || failed.error || 'Could not apply this offer');
            }
            const applied = await applyResponse.json();
            this.busy = false;
            this.dismiss();
            this.options.onApplied?.(applied.cart);
            document.dispatchEvent(new CustomEvent('cart-updated', { bubbles: true }));
        } catch (error) {
            this.busy = false;
            this.showError(error instanceof Error ? error.message : 'Something went wrong');
            this.setConfirmLabel(originalLabel);
            this.refreshValidity();
        }
    }
}

export function openComboOfferModal(options: ComboOfferModalOptions): ComboOfferModal {
    const modal = new ComboOfferModal(options);
    void modal.open();
    return modal;
}
