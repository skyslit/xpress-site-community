# @skyslit/xpress-defense

The shared security and platform library behind [Xpress Site](https://xpress.site), the open-source ecommerce platform for Indian merchants.

Every Xpress Site service (API server, storefront renderer, worker, realtime, analytics and AI) uses this package for:

- **Sessions:** JWT access and refresh tokens, revocation, short-lived and metadata tokens
- **Access control:** URL-based rules with site roles, as Express middleware
- **API keys:** `xpk_` site keys, with per-key and per-site rate limits
- **Email verification:** one-time codes that are hashed, signed and limited to five attempts
- **Email:** sending through AWS SES, with EJS templates and per-address rate limits that block disposable domains
- **Queues:** background jobs over RabbitMQ, with retries and live progress updates
- **Notifications:** Expo push notifications
- **Logging:** batched log shipping with per-request context
- **Bot protection:** Cloudflare Turnstile verification

Xpress Site is open source: **[github.com/skyslit/xpress-site-community](https://github.com/skyslit/xpress-site-community)**. This package's source is in [`xpress-defense-oss/`](https://github.com/skyslit/xpress-site-community/tree/main/xpress-defense-oss). Run the whole platform locally with one Docker command; see the repository README.

## Install

```bash
npm install @skyslit/xpress-defense redis
```

`redis` is a peer dependency.

Requires **Node.js 20.19 or newer**, and access to **MongoDB** and **Redis**. Queues also need **RabbitMQ**, and email needs **AWS SES**.

## Configuration

The package reads its configuration from environment variables. You only need the ones for the features you use.

| Variable | Used by | Purpose |
|---|---|---|
| `JWT_SECRET` | Sessions, verification | Signs access, refresh and verification tokens. Use a long random value. |
| `INTERNAL_SECRET_KEY` | Access control, verification | Lets trusted services call each other with the `x-internal-secret-key` header. Use a long random value and never send it to browsers. |
| `MONGO_URI` | Most features | MongoDB connection string |
| `REDIS_URL` | Sessions, rate limits, verification | Redis connection string |
| `RABBIT_MQ_ENDPOINT` | Queues | RabbitMQ (AMQP) URL |
| `SOCKET_SERVER_ENDPOINT` | Queues | Where job progress updates are posted |
| `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Email | AWS SES credentials |
| `FROM_EMAIL` | Email | Default sender address |
| `TURNSTILE_SECRET_KEY` | Bot protection | Cloudflare Turnstile secret |
| `API_RATE_LIMIT_PER_KEY`, `API_RATE_LIMIT_PER_SITE` | API keys | Requests allowed per minute (defaults: 120 per key, 300 per site) |
| `XPRESS_LOGGER_URL`, `XPRESS_LOG_PROJECT` | Logging | Log collector endpoint and project name. Logging is off when the URL is unset. |

## Usage

The package exports its features as grouped objects:

```ts
import {
    xpressSecurity, // sessions, access control, API keys, verification, email, bot protection
    xpressQueue,    // RabbitMQ queues and jobs
    xpressUtils,    // notifications
    xpressLogs,     // log shipping
} from '@skyslit/xpress-defense';
```

### Protect Express routes

Rules are matched against the request path, in order; the first match wins. `public` routes are open to everyone, `authenticated` routes need a valid access token, and `authorized` routes also need the listed roles on the site in the request. The site is read from a `/sites/<siteId>` segment in the path, or from a `siteId` query or body field.

```ts
import express from 'express';
import { xpressSecurity, type AccessControlRule } from '@skyslit/xpress-defense';

const rules: AccessControlRule[] = [
    { urlPath: '/api/health', access: 'public' },
    { urlPath: '/api/me', access: 'authenticated' },
    {
        urlPath: '/api/sites/',
        match: 'starts-with',
        access: 'authorized',
        requiredRoles: ['owner', 'manager'],
        allowApiKey: true, // also accept site API keys (X-API-Key: xpk_...)
    },
];

const app = express();
app.use(express.json());
app.use(xpressSecurity.acl.expressAuthMiddleware(rules));
```

Requests that match no rule are rejected. Rejected requests get a JSON `{ message }` with status 401 or 403, or 429 when an API key is over its rate limit; rate-limit headers (`RateLimit-*`, `Retry-After`) are set on API-key requests. Use `match: 'regexp'` for [path-to-regexp](https://www.npmjs.com/package/path-to-regexp) patterns such as `/api/sites/:siteId/orders`.

### Sign a user in

```ts
const { email } = xpressSecurity.utils.normalizeEmail('  Asha@Example.com ');

// 1. Send a one-time code
const { otp, token } = await xpressSecurity.identity.initiateIdentityVerification(email, '10m');
await xpressSecurity.communication.sendEmail({
    to: [email],
    subject: `Your code is ${otp}`,
    body: { html: `<p>Your code is <b>${otp}</b></p>` },
});

// 2. Verify the code the user typed, together with the token from step 1
const result = await xpressSecurity.identity.verifyIdentity(
    xpressSecurity.utils.normalizeEmail(email),
    codeFromUser,
    token,
);

// 3. Create a session
if (result.verified) {
    const session = await xpressSecurity.userSession.createUserSession(email, 'email', 'web');
    // session.accessToken (15 minutes) and session.refreshToken (7 days)
}
```

Refresh and revoke sessions with `xpressSecurity.userSession.reissueTokens(refreshToken)` and `revokeSessionByToken(token)`.

### Run background jobs

Extend `Queue` and implement `onItem`; push work with `pushToQueue`:

```ts
import { xpressQueue } from '@skyslit/xpress-defense';

class ResizeImages extends xpressQueue.Queue {
    async onItem(item: InstanceType<typeof xpressQueue.QueueItem>) {
        // ...do the work
    }
}

new ResizeImages('resize-images');

await xpressQueue.pushToQueue('resize-images', { imageId: '...' });
```

### Ship logs

```ts
import express from 'express';
import { xpressLogs } from '@skyslit/xpress-defense';

const app = express();
xpressLogs.start();
app.use(xpressLogs.requestMiddleware);
xpressLogs.setContext({ siteId });
```

## Security notes

- **Secrets:** `JWT_SECRET` and `INTERNAL_SECRET_KEY` protect every session and internal call, so keep them long, random and server-side only.
- **Internal keys:** they are compared in constant time.
- **Verification codes:** stored only as bcrypt hashes inside a signed token, and limited to five attempts each.
- **API keys:** stored as SHA-256 hashes, never in plain text.

To report a security issue, please contact the maintainers privately instead of opening a public issue. For bugs and feature requests, use [GitHub issues](https://github.com/skyslit/xpress-site-community/issues).

## License

[Apache License 2.0](LICENSE). Copyright 2026 Skyslit Network Private Limited.

This package is Apache 2.0 so that any project can depend on it. The rest of Xpress Site is licensed under AGPL-3.0; see [LICENSING.md](https://github.com/skyslit/xpress-site-community/blob/main/LICENSING.md).

"Xpress Site" is a trademark of Skyslit Network Private Limited; see [TRADEMARKS.md](https://github.com/skyslit/xpress-site-community/blob/main/TRADEMARKS.md).
