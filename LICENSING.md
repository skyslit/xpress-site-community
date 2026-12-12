# Licensing

Copyright © 2026 Skyslit Network Private Limited.

Xpress Site is free software. Most of this repository is licensed under the **GNU Affero General Public License, version 3 only** (AGPL-3.0-only). Two parts use more permissive licenses so they are easier to build on.

| Path | License | File |
|---|---|---|
| Everything not listed below | AGPL-3.0-only | [`LICENSE`](LICENSE) |
| [`xpress-defense-oss/`](xpress-defense-oss) (the `@skyslit/xpress-defense` npm package) | Apache-2.0 | [`xpress-defense-oss/LICENSE`](xpress-defense-oss/LICENSE) |
| [`xpress-renderer/templates/`](xpress-renderer/templates) (bundled storefront and email templates) | MIT | [`xpress-renderer/templates/LICENSE`](xpress-renderer/templates/LICENSE) |

## What the AGPL means for you

- **Running Xpress Site, unmodified, for your own store:** nothing extra is required.
- **Changing the platform** (the API server, renderer, admin app, worker, plugins and so on) **and letting people use it over a network**, for example as a hosted service: you must offer those users the complete source code of your modified version, under AGPL-3.0.
- **Building a payment gateway, courier or other integration inside this repository:** it becomes part of the platform and is covered by the AGPL. We welcome these as contributions.

This summary is for convenience only. The license texts are what apply.

## Templates exception

Storefront templates are meant to be yours: you should be able to customise a theme for your store, or sell themes to merchants, without publishing them under the AGPL.

**Additional permission under section 7 of the GNU AGPL version 3:**

> A "Template" is a set of files that the Xpress Site renderer loads to present a storefront, such as HTML or EJS page and block files, stylesheets, client-side scripts, images, fonts and template configuration, which interacts with Xpress Site only through the template interface the renderer provides.
>
> You may create, modify, use, distribute and sell Templates under terms of your choice. A Template is not, by itself, considered a work based on Xpress Site, and serving a Template from Xpress Site does not require you to offer the Template's source under this License.
>
> This permission does not cover changes to Xpress Site itself, including the renderer. Those remain subject to this License.

## Trademarks

The licenses above cover the code, not the names. "Xpress Site", "xpress.site" and the Xpress Site logos are trademarks of Skyslit Network Private Limited. See [TRADEMARKS.md](TRADEMARKS.md) for how you may use them; in short, if you distribute a modified version, give it a different name.
