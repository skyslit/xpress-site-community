export type EffectiveWarranty = {
    enabled: boolean;
    days: number;
    label: string;
    note: string;
};

export type EffectiveReturn = {
    enabled: boolean;
    days: number;
    label: string;
};

export type EffectiveFreeDelivery = {
    enabled: boolean;
    above: number | null;
    label: string;
};

export type ProductHighlights = {
    warranty: EffectiveWarranty;
    returns: EffectiveReturn;
    freeDelivery: EffectiveFreeDelivery;
    securePayment: boolean;
    payOnDelivery: boolean;
};

function trimNote(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
}

const DAYS_PER_YEAR = 365;

function formatWarrantyLabel(days: number): string {
    const n = Number(days) || 0;
    if (n <= 0) return '';
    if (n % DAYS_PER_YEAR === 0 && n >= DAYS_PER_YEAR) {
        const years = n / DAYS_PER_YEAR;
        return years === 1 ? '1 Year Warranty' : `${years} Year Warranty`;
    }
    return n === 1 ? '1 Day Warranty' : `${n} Days Warranty`;
}

function getEffectiveWarranty(product?: any, storeSettings?: any): EffectiveWarranty {
    const disabled: EffectiveWarranty = { enabled: false, days: 0, label: '', note: '' };

    if (product?.useProductWarranty === true) {
        const days = Number(product.warrantyPeriodDays) || 0;
        if (days <= 0) return disabled;
        return {
            enabled: true,
            days,
            label: formatWarrantyLabel(days),
            note: trimNote(product.warrantyNote),
        };
    }

    const tradePolicies = storeSettings?.tradePolicies || {};
    if (tradePolicies.warrantyEnabled !== true) return disabled;

    const days = Number(tradePolicies.warrantyDays) || 0;
    if (days <= 0) return disabled;

    return {
        enabled: true,
        days,
        label: formatWarrantyLabel(days),
        note: trimNote(tradePolicies.warrantyNote),
    };
}

function formatReturnLabel(days: number): string {
    const n = Number(days) || 0;
    if (n <= 0) return '';
    return n === 1 ? '1 Day Return' : `${n} Days Return`;
}

function getEffectiveReturn(product?: any, storeSettings?: any): EffectiveReturn {
    const disabled: EffectiveReturn = { enabled: false, days: 0, label: '' };

    if (product?.useProductReturnPolicy === true) {
        const days = Number(product.returnWindowDays) || 0;
        if (days <= 0) return disabled;
        return { enabled: true, days, label: formatReturnLabel(days) };
    }

    const tradePolicies = storeSettings?.tradePolicies || {};
    if (tradePolicies.returnEnabled !== true) return disabled;

    const days = Number(tradePolicies.returnDays) || 0;
    if (days <= 0) return disabled;

    return { enabled: true, days, label: formatReturnLabel(days) };
}

function formatFreeDeliveryLabel(above: number, currencySymbol: string): string {
    if (above > 0) {
        return `Free Delivery above ${currencySymbol}${above.toLocaleString('en-IN')}`;
    }
    return 'Free Delivery';
}

function getFreeDelivery(defaultDeliveryOption: any, currencySymbol: string): EffectiveFreeDelivery {
    const disabled: EffectiveFreeDelivery = { enabled: false, above: null, label: '' };
    if (defaultDeliveryOption?.offerFreeDelivery !== true) return disabled;

    const above = typeof defaultDeliveryOption.minOrderValue === 'number'
        ? defaultDeliveryOption.minOrderValue
        : 0;

    return { enabled: true, above, label: formatFreeDeliveryLabel(above, currencySymbol) };
}

function getSecurePayment(storeSettings?: any): boolean {
    return storeSettings?.razorpayEnabled === true || storeSettings?.upiEnabled === true;
}

function getPayOnDelivery(storeSettings?: any): boolean {
    return storeSettings?.codEnabled === true;
}

export function getProductHighlights(
    product: any,
    storeSettings: any,
    defaultDeliveryOption: any,
    currencySymbol: string,
): ProductHighlights {
    const isDigital = product?.isDigital === true;
    const disabledWarranty: EffectiveWarranty = { enabled: false, days: 0, label: '', note: '' };
    const disabledReturn: EffectiveReturn = { enabled: false, days: 0, label: '' };
    const disabledFreeDelivery: EffectiveFreeDelivery = { enabled: false, above: null, label: '' };

    return {
        warranty: isDigital ? disabledWarranty : getEffectiveWarranty(product, storeSettings),
        returns: isDigital ? disabledReturn : getEffectiveReturn(product, storeSettings),
        freeDelivery: isDigital ? disabledFreeDelivery : getFreeDelivery(defaultDeliveryOption, currencySymbol),
        securePayment: getSecurePayment(storeSettings),
        payOnDelivery: isDigital ? false : getPayOnDelivery(storeSettings),
    };
}
