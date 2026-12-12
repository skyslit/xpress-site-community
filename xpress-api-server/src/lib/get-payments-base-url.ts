import getBaseDomain from './get-base-domain';

export function getPaymentsBaseUrl(): string {
    const configured = process.env.PAYMENTS_BASE_URL?.trim();
    if (configured) {
        return configured.replace(/\/+$/, '');
    }

    const baseDomain = getBaseDomain();
    if (baseDomain) {
        return `https://payments.${baseDomain}`;
    }

    throw new Error('PAYMENTS_BASE_URL or BASE_DOMAIN is not configured');
}
