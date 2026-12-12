export type FetchCall = {
    url: string;
    init?: RequestInit;
};

export const fetchCalls: FetchCall[] = [];

type FetchHandler = (url: string, init?: RequestInit) => Promise<Response>;

let handler: FetchHandler = async () => new Response('{}', { status: 200 });

export function setFetchHandler(next: FetchHandler) {
    handler = next;
}

export function resetFetchHandler() {
    handler = async () => new Response('{}', { status: 200 });
}

export function installFetchStub() {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string'
            ? input
            : input instanceof URL
                ? input.toString()
                : input.url;
        fetchCalls.push({ url, init });
        return handler(url, init);
    }) as typeof fetch;
}
