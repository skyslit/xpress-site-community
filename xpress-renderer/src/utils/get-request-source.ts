import http from 'http';

export function getRequestSource(req: http.IncomingMessage) {
    const raw = req.headers['host'] || '';
    return { host: raw.split(':')[0] };
}
