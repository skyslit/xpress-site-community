export default function getBaseDomain(): string {
    try {
        if (process.env.BASE_DOMAIN) {
            return process.env.BASE_DOMAIN;
        }
    } catch {
        // ignore
    }

    if ((globalThis as { __baseDomain?: string }).__baseDomain) {
        return (globalThis as { __baseDomain?: string }).__baseDomain!;
    }

    return '';
}

export function buildPrimaryDomain(slug: string): string {
    const baseDomain = getBaseDomain();
    if (!baseDomain) {
        throw new Error('BASE_DOMAIN is not configured');
    }

    return `${slug}.${baseDomain}`;
}
