export type DefenseConfig = {
    encodedSecret: Uint8Array;
    rawSecret: string;
}

let configCache: DefenseConfig | null = null;

export const getConfig = (): DefenseConfig => {
    if (!process?.env?.JWT_SECRET) {
        throw new Error('JWT_SECRET is not available');
    }

    if (configCache) {
        return configCache;
    }

    const secret = new TextEncoder().encode(process.env.JWT_SECRET!);

    configCache = {
        encodedSecret: secret,
        rawSecret: process.env.JWT_SECRET!,
    }

    return configCache;
}