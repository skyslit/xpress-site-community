import crypto from 'crypto';
import Razorpay from 'razorpay';
import type { BillingCurrency } from './billing-currency';

let razorpayClient: Razorpay | null = null;

function getRazorpayClient(): Razorpay {
    if (!razorpayClient) {
        razorpayClient = new Razorpay({
            key_id: process.env.RAZORPAY_KEY_ID || '',
            key_secret: process.env.RAZORPAY_KEY_SECRET || '',
        });
    }
    return razorpayClient;
}

/**
 * Created on first use rather than at import: the Razorpay SDK throws without a
 * key, which would stop the whole API server from starting on installs that do
 * not use Razorpay (e.g. self-hosted).
 */
export const razorpayInstance = new Proxy({} as Razorpay, {
    get: (_target, property) => Reflect.get(getRazorpayClient(), property),
});

export const pricePlan = {
    standard: {
        retail: process.env.STANDARD_RETAIL_PLAN_ID,
        partner: process.env.STANDARD_PARTNER_PLAN_ID,
        direct: process.env.DIRECT_PLAN_ID,
    },
    pro: {
        retail: process.env.RETAIL_PLAN_ID,
        partner: process.env.PARTNER_PLAN_ID,
        direct: process.env.DIRECT_PLAN_ID,
    },
    commercial: {
        retail: process.env.COMMERCIAL_RETAIL_PLAN_ID,
        partner: process.env.COMMERCIAL_PARTNER_PLAN_ID,
        direct: process.env.DIRECT_PLAN_ID,
    },
    enterprise: {
        retail: process.env.COMMERCIAL_RETAIL_PLAN_ID,
        partner: process.env.COMMERCIAL_PARTNER_PLAN_ID,
        direct: process.env.DIRECT_PLAN_ID,
    }
}

type FrequencyPlanIds = {
    monthly?: string
    yearly?: string
}

export const pricePlanV2: Record<
    string,
    Record<BillingCurrency, FrequencyPlanIds>
> = {
    lite: {
        INR: {
            monthly: process.env.LITE_MONTHLY_PLAN_ID,
            yearly: process.env.LITE_YEARLY_PLAN_ID,
        },
        AED: {
            monthly: process.env.LITE_AED_MONTHLY_PLAN_ID,
            yearly: process.env.LITE_AED_YEARLY_PLAN_ID,
        },
        USD: {
            monthly: process.env.LITE_USD_MONTHLY_PLAN_ID,
            yearly: process.env.LITE_USD_YEARLY_PLAN_ID,
        },
    },
    litePlus: {
        INR: {
            monthly: process.env.LITE_PLUS_MONTHLY_PLAN_ID,
            yearly: process.env.LITE_PLUS_YEARLY_PLAN_ID,
        },
        AED: {
            monthly: process.env.LITE_PLUS_AED_MONTHLY_PLAN_ID,
            yearly: process.env.LITE_PLUS_AED_YEARLY_PLAN_ID,
        },
        USD: {
            monthly: process.env.LITE_PLUS_USD_MONTHLY_PLAN_ID,
            yearly: process.env.LITE_PLUS_USD_YEARLY_PLAN_ID,
        },
    },
    pro: {
        INR: {
            monthly: process.env.PRO_MONTHLY_PLAN_ID,
            yearly: process.env.PRO_YEARLY_PLAN_ID,
        },
        AED: {
            monthly: process.env.PRO_AED_MONTHLY_PLAN_ID,
            yearly: process.env.PRO_AED_YEARLY_PLAN_ID,
        },
        USD: {
            monthly: process.env.PRO_USD_MONTHLY_PLAN_ID,
            yearly: process.env.PRO_USD_YEARLY_PLAN_ID,
        },
    },
    commercial: {
        INR: {
            monthly: process.env.COMMERCIAL_MONTHLY_PLAN_ID,
        },
        AED: {},
        USD: {},
    },
}

export function verifySignature(subscription_id: string, payment_id: string, signature: string): boolean {
    const generated_signature = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || '')
        .update(payment_id + "|" + subscription_id)
        .digest('hex');

    return generated_signature === signature;
}

export function verifyOrderSignature(order_id: string, payment_id: string, signature: string): boolean {
    const generated_signature = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || '')
        .update(order_id + "|" + payment_id)
        .digest('hex');

    return generated_signature === signature;
}
