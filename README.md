# Xpress Site

**Open-source ecommerce, built for Indian merchants.**

Xpress Site is a complete platform for running an online store: storefront, admin app, catalog, orders, payments, shipping, reviews, analytics and AI tools. It is built for how Indian merchants sell, with UPI and INR pricing, GST, and Indian payment gateways and couriers.

It is open source, so you are free to:

- **Host it yourself**: run the whole platform on your own machine or server.
- **Build for it**: storefront templates, payment gateways, courier partners, dropshipping suppliers.
- **Customise it**: change anything to fit your business.
- **Contribute**: help improve the platform for every merchant who uses it.

More than **50,000 stores** run on the cloud version at **[xpress.site](https://xpress.site)**.

---

## Run it locally in one command

```bash
docker run -d --name xpress -p 5080:5080 -p 5090:5090 -v xpress-data:/data skyslit/xpress-site-community:latest
```

When the container is up, open:

| | URL |
|---|---|
| **Admin app** | http://localhost:5090 |
| **Storefront** | http://localhost:5080 |

On first visit the admin app asks you to create the owner account (email, password and two security questions). Until a store exists, the storefront sends you to the admin app.

The first start takes a few minutes while the container sets up its database and loads the template images. Follow progress with:

```bash
docker logs -f xpress
```

Everything the platform stores (database, media, logs and generated secrets) lives in the `xpress-data` volume. Back up that volume and you have backed up the installation.

> [!NOTE]
> **This Docker image is for running Xpress Site locally**, so you can develop custom templates, payment gateways, courier partners or dropshipping suppliers.
>
> **For a production store, we recommend the cloud version at [xpress.site](https://xpress.site), for just ₹99/month, with excellent support included.**

---

## System requirements

To run the container locally:

| | Minimum | Recommended |
|---|---|---|
| **Docker** | Docker Desktop (macOS, or Windows with WSL 2) or Docker Engine on Linux | Latest stable |
| **CPU** | 2 cores, 64-bit x86 (amd64) or ARM64 | 4 cores |
| **Memory available to Docker** | 4 GB | 8 GB |
| **Free disk space** | 10 GB | 20 GB, if you'll upload a lot of media |
| **Ports** | 5080 and 5090 free | — |

- **Download size:** about 1 GB. Unpacked, the image uses about 4.5 GB.
- **ARM:** the bundled MongoDB needs ARMv8.2-A or newer. Apple Silicon Macs and AWS Graviton work. Raspberry Pi 4 does not.
- **Docker Desktop:** check the memory limit under *Settings → Resources* and raise it to at least 4 GB.
- **Memory use:** the platform uses about 1 GB of memory when idle. The extra headroom is for builds, image processing and the AI services.

### Running on different ports

The app builds links between the storefront and the admin app from two URLs. If you map other host ports, set both to match:

```bash
docker run -d --name xpress -p 8080:5080 -p 8090:5090 -v xpress-data:/data \
  -e XPRESS_STORE_URL=http://localhost:8080 \
  -e XPRESS_ADMIN_URL=http://localhost:8090 \
  skyslit/xpress-site-community:latest
```

### Stopping, starting and removing

```bash
docker stop xpress
```

```bash
docker start xpress
```

Deleting the container keeps your data in the `xpress-data` volume:

```bash
docker rm -f xpress
```

To delete all store data as well (this cannot be undone):

```bash
docker volume rm xpress-data
```

---

## What's inside

The image runs the whole stack in one container: the Node services, nginx, MongoDB, Redis and RabbitMQ.

| Package | What it does |
|---|---|
| [`xpress-web`](xpress-web) | Admin app for merchants (React + Vite) |
| [`xpress-renderer`](xpress-renderer) | Storefront server: renders store pages, cart, checkout and reviews |
| [`xpress-renderer-client`](xpress-renderer-client) | Browser script that runs on storefront pages |
| [`xpress-api-server`](xpress-api-server) | Main REST API behind the admin app |
| [`xpress-worker`](xpress-worker) | Background jobs from RabbitMQ: image and video processing, order processing, catalogue sync |
| [`xpress-socket`](xpress-socket) | Realtime updates over Socket.IO |
| [`xpress-plugins`](xpress-plugins) | Payment gateway and courier integrations |
| [`xpress-analytics`](xpress-analytics) | Store analytics |
| [`xpress-ai`](xpress-ai) | AI features for merchants |
| [`xpress-defense-oss`](xpress-defense-oss) | Shared security library: sessions, access control, API keys, rate limits, email, queues. Published as [`@skyslit/xpress-defense`](https://www.npmjs.com/package/@skyslit/xpress-defense) |
| [`xpress-jobs`](xpress-jobs) | One-off maintenance scripts and scheduled tasks |

---

## Build for Xpress Site

### Storefront templates

Storefront themes live in [`xpress-renderer/templates`](xpress-renderer/templates); start from `default` or `dark`. When working locally, edit the templates directly.

To build templates for stores on the cloud platform, use the Xpress CLI, published on npm as [`@xpress.site/cli`](https://www.npmjs.com/package/@xpress.site/cli). It creates, previews and deploys templates:

```bash
npx @xpress.site/cli templates --help
```

### Payment gateways

Gateways live in [`xpress-plugins/src/pgs`](xpress-plugins/src/pgs), grouped by region:

- [`in/razorpay`](xpress-plugins/src/pgs/in/razorpay)
- [`in/cashfree`](xpress-plugins/src/pgs/in/cashfree)
- [`global/stripe`](xpress-plugins/src/pgs/global/stripe)

To add a gateway, add a router next to these and register it in [`provider-catalog.ts`](xpress-plugins/src/provider-catalog.ts), which lists every provider shown to merchants.

### Courier partners

Couriers live in [`xpress-plugins/src/shipping`](xpress-plugins/src/shipping); [`in/shiprocket`](xpress-plugins/src/shipping/in/shiprocket) is the reference integration. Add a new courier the same way: a router plus an entry in `provider-catalog.ts`.

### Dropshipping suppliers

Supplier integrations are a great place to contribute. If you are planning one, open an issue first so we can agree on where it fits.

---

## Contributing

Contributions are welcome: bug fixes, new integrations, templates, docs and translations.

1. Fork the repository and create a branch for your change.
2. Run the stack locally with the Docker command above, or run the package you're changing on its own with `npm install` and its `npm run` scripts.
3. Add or update tests where the package has them (for example, `npm test` in `xpress-defense-oss`).
4. Open a pull request that explains what you changed and why.

For larger changes, such as a new integration or a change to how services talk to each other, please open an issue first to discuss the approach.

---

## Cloud or self-hosted?

| | **Cloud** ([xpress.site](https://xpress.site)) | **Self-hosted** (this repo) |
|---|---|---|
| Best for | Running a real store | Development, customisation, learning |
| Price | ₹99/month | Free (you pay for your own infrastructure) |
| Setup | Sign up and start selling | One `docker run` command |
| Updates, backups, security | Handled for you | Your responsibility |
| Support | Excellent support included | Community, via GitHub issues |

---

## License

Xpress Site is licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only). You can run it, study it, change it and share it. If you run a modified version as a service for others, you must share your changes under the same license.

Some parts use more permissive licenses:

- **`xpress-defense-oss`** (`@skyslit/xpress-defense` on npm): [Apache 2.0](xpress-defense-oss/LICENSE)
- **Bundled templates** in `xpress-renderer/templates`: [MIT](xpress-renderer/templates/LICENSE)
- **Your own storefront templates**: yours to license however you like, including selling them, under the templates exception

See [LICENSING.md](LICENSING.md) for the details and the templates exception, and [TRADEMARKS.md](TRADEMARKS.md) for how you may use the Xpress Site name and logos.
