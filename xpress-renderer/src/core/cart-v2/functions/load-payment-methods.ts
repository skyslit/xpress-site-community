import { Cart } from "..";
import { getDb } from "../../../db";

export type PaymentMethod = {
    id: string;
    name: string;
    description: string;
    isEnabled: boolean;
    isConnected: boolean;
    icon: string;
    extraChargeEnabled: boolean;
    extraChargeType: 'fixed' | 'percentage';
    extraChargeValue: number;
    prePaymentEnabled: boolean;
    prePaymentType: 'fixed' | 'percentage';
    prePaymentValue: number;
    sortOrder?: number;
    label?: string;
    acceptedPayments?: Array<string | { id: string; label: string; description?: string }>;
}

type CatalogCheckout = {
    label: string;
    description: string;
    supportedPayments: Array<{ id: string; label: string; description: string }>;
};

function text(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
}

function readSupportedPayments(value: unknown): CatalogCheckout['supportedPayments'] {
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    const cards: CatalogCheckout['supportedPayments'] = [];
    for (const item of value) {
        if (!item || typeof item !== 'object') continue;
        const record = item as Record<string, unknown>;
        const id = text(record.id);
        const label = text(record.label);
        if (!id || !label || seen.has(id)) continue;
        seen.add(id);
        cards.push({ id, label, description: text(record.description) });
    }
    return cards;
}

async function loadCatalogCheckout(ids: string[]): Promise<Map<string, CatalogCheckout>> {
    const catalogs = new Map<string, CatalogCheckout>();
    const wanted = [...new Set(ids.filter((id) => id && id !== 'cod' && id !== 'upi'))];
    if (wanted.length === 0) return catalogs;
    const docs = await getDb().collection('payment_methods').find(
        { id: { $in: wanted } },
        { projection: { id: 1, label: 1, description: 1, supportedPayments: 1 } },
    ).toArray();
    for (const doc of docs) {
        const id = text(doc.id);
        if (!id) continue;
        catalogs.set(id, {
            label: text(doc.label),
            description: text(doc.description),
            supportedPayments: readSupportedPayments(doc.supportedPayments),
        });
    }
    return catalogs;
}

const INSTRUMENT_LABELS: Record<string, string> = {
    visa: 'Visa',
    mastercard: 'Mastercard',
    amex: 'Amex',
    rupay: 'RuPay',
    upi: 'UPI',
    'google-pay': 'Google Pay',
    phonepe: 'PhonePe',
    paytm: 'Paytm',
    bhim: 'BHIM',
};

function labelForInstrument(id: string, catalog: CatalogCheckout | undefined): string {
    const fromCatalog = catalog?.supportedPayments.find((card) => card.id === id)?.label;
    if (fromCatalog) return fromCatalog;
    return INSTRUMENT_LABELS[id] || id;
}

function resolveAcceptedPayments(
    method: { acceptedPayments?: unknown },
    catalog: CatalogCheckout | undefined,
): CatalogCheckout['supportedPayments'] {
    const supported = catalog?.supportedPayments ?? [];
    if (!Array.isArray(method.acceptedPayments)) return supported;
    if (method.acceptedPayments.length === 0) return [];
    const byId = new Map(supported.map((card) => [card.id, card]));
    const resolved: CatalogCheckout['supportedPayments'] = [];
    const seen = new Set<string>();
    for (const entry of method.acceptedPayments) {
        if (typeof entry === 'string') {
            const id = entry.trim();
            if (!id || seen.has(id)) continue;
            seen.add(id);
            const card = byId.get(id);
            resolved.push(card ?? { id, label: labelForInstrument(id, catalog), description: '' });
            continue;
        }
        if (!entry || typeof entry !== 'object') continue;
        const record = entry as Record<string, unknown>;
        const id = text(record.id);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const savedLabel = text(record.label);
        resolved.push({
            id,
            label: savedLabel || labelForInstrument(id, catalog),
            description: text(record.description),
        });
    }
    return resolved;
}

function resolveCheckoutLabel(method: { id: string; name?: string; label?: unknown }, catalog: CatalogCheckout | undefined): string {
    const siteLabel = text(method.label);
    if (siteLabel) return siteLabel;
    if (catalog?.label) return catalog.label;
    if (method.id === 'razorpay') return 'Pay online (UPI, Credit/Debit Card)';
    return text(method.name) || method.id;
}

function resolveCheckoutDescription(method: { description?: unknown }, catalog: CatalogCheckout | undefined): string {
    const siteDescription = text(method.description);
    if (siteDescription) return siteDescription;
    return catalog?.description ?? '';
}

function paymentMethodGroup(id: string): number {
    if (id === 'cod') return 2;
    if (id === 'upi') return 1;
    return 0;
}

function onlineSortOrder(method: { sortOrder?: unknown }): number {
    const value = Number(method.sortOrder);
    return Number.isFinite(value) ? value : 0;
}

function comparePaymentMethods(a: PaymentMethod, b: PaymentMethod): number {
    const groupDiff = paymentMethodGroup(a.id) - paymentMethodGroup(b.id);
    if (groupDiff !== 0) return groupDiff;
    const orderDiff = onlineSortOrder(a) - onlineSortOrder(b);
    if (orderDiff !== 0) return orderDiff;
    return String(a.name || a.id).localeCompare(String(b.name || b.id));
}

export async function loadPaymentMethods(cart: Cart) {
    const storeSettings = await cart.getStoreSettings();
    const enabledPaymentMethods = storeSettings.paymentMethods.filter((method: PaymentMethod) => method.isEnabled && method.isConnected);

    cart.data.paymentFee = 0;
    const onlineIds = enabledPaymentMethods
        .map((method: PaymentMethod) => method.id)
        .filter((id: string) => id !== 'cod' && id !== 'upi');
    const catalogs = await loadCatalogCheckout(onlineIds);
    cart.data.paymentMethods = enabledPaymentMethods
        .map((method: any) => {
        const sortOrder = Number(method.sortOrder);
        const catalog = catalogs.get(method.id);
        const online = method.id !== 'cod' && method.id !== 'upi';
        const base = {
            id: method.id,
            name: method.name,
            description: online ? resolveCheckoutDescription(method, catalog) : method.description,
            ...(online ? { label: resolveCheckoutLabel(method, catalog) } : {}),
            isEnabled: method.isEnabled,
            isConnected: method.isConnected,
            icon: method.icon,
            extraChargeEnabled: method.extraChargeEnabled,
            extraChargeType: method.extraChargeType,
            extraChargeValue: method.extraChargeValue,
            prePaymentEnabled: method?.prePaymentEnabled ?? false,
            prePaymentType: method?.prePaymentType,
            prePaymentValue: method?.prePaymentValue,
            ...(Number.isFinite(sortOrder) ? { sortOrder } : {}),
            ...(online ? { acceptedPayments: resolveAcceptedPayments(method, catalog) } : {}),
        };
        if (method.id === 'upi') {
            return {
                ...base,
                upiId: method.upiId || null,
                upiRequireTransactionId: method.upiRequireTransactionId === true,
            };
        }
        return base;
    })
        .sort(comparePaymentMethods);

    const methods = cart.data.paymentMethods ?? [];

    if (!cart.data.selectedPaymentMethodId) {
        cart.data.selectedPaymentMethodId = methods[0]?.id;
    }

    if (cart.data.type === 'in-app-sale') {
        cart.data.selectedPaymentMethodId = 'cod';
    }

    return cart;
}