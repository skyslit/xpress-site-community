#!/bin/sh
set -eu

: "${VITE_API_BASE_URL:?VITE_API_BASE_URL is required}"
: "${VITE_BASE_DOMAIN:?VITE_BASE_DOMAIN is required}"
: "${VITE_PREVIEW_BASE_DOMAIN:?VITE_PREVIEW_BASE_DOMAIN is required}"

base_domain="${VITE_BASE_DOMAIN}"
preview_base_domain="${VITE_PREVIEW_BASE_DOMAIN}"
api_base_url="${VITE_API_BASE_URL}"

case "${base_domain}" in
  *[!a-zA-Z0-9.-]* | '' | .* | *.)
    echo "VITE_BASE_DOMAIN is not a valid hostname: ${base_domain}" >&2
    exit 1
    ;;
esac

case "${preview_base_domain}" in
  *[!a-zA-Z0-9.-]* | '' | .* | *.)
    echo "VITE_PREVIEW_BASE_DOMAIN is not a valid hostname: ${preview_base_domain}" >&2
    exit 1
    ;;
esac

case "${api_base_url}" in
  https://*[!a-zA-Z0-9.:/-]* | http://*[!a-zA-Z0-9.:/-]* | '')
    echo "VITE_API_BASE_URL is not a valid origin: ${api_base_url}" >&2
    exit 1
    ;;
esac

case "${api_base_url}" in
  https://* | http://*)
    ;;
  *)
    echo "VITE_API_BASE_URL must be an http(s) origin: ${api_base_url}" >&2
    exit 1
    ;;
esac

recaptcha_site_key="${VITE_RECAPTCHA_SITE_KEY:-}"

# Optional: public media base URL (self-hosted local storage, e.g. http://localhost:3000/cdn).
public_asset_base_url="${VITE_PUBLIC_ASSET_BASE_URL:-}"
public_asset_origin=""
if [ -n "${public_asset_base_url}" ]; then
  case "${public_asset_base_url}" in
    https://*[!a-zA-Z0-9.:/_-]* | http://*[!a-zA-Z0-9.:/_-]*)
      echo "VITE_PUBLIC_ASSET_BASE_URL is not a valid URL: ${public_asset_base_url}" >&2
      exit 1
      ;;
    https://* | http://*)
      ;;
    *)
      echo "VITE_PUBLIC_ASSET_BASE_URL must be an http(s) URL: ${public_asset_base_url}" >&2
      exit 1
      ;;
  esac
  # scheme://host[:port] for the CSP source list
  public_asset_origin="$(printf '%s' "${public_asset_base_url}" | sed -E 's#^(https?://[^/]+).*#\1#')"
fi

# Optional: fixed storefront URL for self-hosted single-site installs
# (e.g. http://localhost:3000). Store links use it instead of the site's domain.
store_url="${VITE_STORE_URL:-}"
if [ -n "${store_url}" ]; then
  case "${store_url}" in
    https://*[!a-zA-Z0-9.:/_-]* | http://*[!a-zA-Z0-9.:/_-]*)
      echo "VITE_STORE_URL is not a valid URL: ${store_url}" >&2
      exit 1
      ;;
    https://* | http://*)
      ;;
    *)
      echo "VITE_STORE_URL must be an http(s) URL: ${store_url}" >&2
      exit 1
      ;;
  esac
fi

# Optional, for self-hosted installs that serve everything from their own ports.
# VITE_SOCKET_URL: realtime server origin (e.g. http://localhost:5090, where nginx
#   proxies /socket.io/). Default: https://socket.<VITE_BASE_DOMAIN>.
# VITE_PDF_URL: PDF service base URL (e.g. http://localhost:5090/_xpress/pdf);
#   print links open it in a new tab, so it needs no CSP entry.
#   Default: https://pdf.<VITE_BASE_DOMAIN>.
# VITE_PREVIEW_PUBLIC_URL: site-editor preview origin pattern (e.g.
#   http://preview.localhost:5080; previews open at <id>.preview.localhost:5080).
#   Default: https://<id>.<VITE_PREVIEW_BASE_DOMAIN>.
check_origin() { # name value
  case "$2" in
    https://*[!a-zA-Z0-9.:-]* | http://*[!a-zA-Z0-9.:-]*)
      echo "$1 must be a bare http(s) origin (no path): $2" >&2
      exit 1
      ;;
    https://?* | http://?*)
      ;;
    *)
      echo "$1 must be an http(s) origin: $2" >&2
      exit 1
      ;;
  esac
}

socket_url="${VITE_SOCKET_URL:-}"
socket_csp="wss://socket.${base_domain}"
if [ -n "${socket_url}" ]; then
  check_origin VITE_SOCKET_URL "${socket_url}"
  # socket.io starts over http(s) polling, then upgrades to ws(s)
  socket_csp="${socket_url} $(printf '%s' "${socket_url}" | sed -E 's#^http#ws#')"
fi

pdf_url="${VITE_PDF_URL:-}"
if [ -n "${pdf_url}" ]; then
  case "${pdf_url}" in
    https://*[!a-zA-Z0-9.:/_-]* | http://*[!a-zA-Z0-9.:/_-]*)
      echo "VITE_PDF_URL has characters that are not allowed: ${pdf_url}" >&2
      exit 1
      ;;
    https://?* | http://?*)
      ;;
    *)
      echo "VITE_PDF_URL must be an http(s) URL: ${pdf_url}" >&2
      exit 1
      ;;
  esac
fi

preview_public_url="${VITE_PREVIEW_PUBLIC_URL:-}"
preview_frame_csp="https://*.${preview_base_domain}"
if [ -n "${preview_public_url}" ]; then
  check_origin VITE_PREVIEW_PUBLIC_URL "${preview_public_url}"
  # http://preview.localhost:5080 -> http://*.preview.localhost:5080
  preview_frame_csp="$(printf '%s' "${preview_public_url}" | sed -E 's#^(https?://)#\1*.#')"
fi

# The Design page embeds the storefront itself: allow the fixed store origin.
store_frame_csp=""
if [ -n "${store_url}" ]; then
  store_frame_csp="$(printf '%s' "${store_url}" | sed -E 's#^(https?://[^/]+).*#\1#')"
fi

cat > /usr/share/nginx/html/config.js <<EOF
window.__XPRESS_WEB_ENV__ = {
  VITE_API_BASE_URL: "${api_base_url}",
  VITE_BASE_DOMAIN: "${base_domain}",
  VITE_RECAPTCHA_SITE_KEY: "${recaptcha_site_key}",
  VITE_PUBLIC_ASSET_BASE_URL: "${public_asset_base_url}",
  VITE_STORE_URL: "${store_url}",
  VITE_SOCKET_URL: "${socket_url}",
  VITE_PDF_URL: "${pdf_url}"
};
EOF

# Plain-http deployments (self-hosted on localhost) must not tell the browser to
# switch to https: set XPRESS_WEB_HTTPS=false to drop upgrade-insecure-requests
# and HSTS.
https_only="${XPRESS_WEB_HTTPS:-true}"

csp="default-src 'self'; base-uri 'self'; object-src 'none'; media-src 'self' blob: https://static.xpress.site https://cdn.${base_domain} ${public_asset_origin}; img-src 'self' data: blob: https://cdn.${base_domain} ${public_asset_origin} https://*.cdninstagram.com https://*.fbcdn.net https://*.instagram.com https://*.fbsbx.com https://scontent.cdninstagram.com https://images.pexels.com https://i.ytimg.com; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' https://static.cloudflareinsights.com https://www.google.com https://www.gstatic.com; worker-src 'self'; connect-src 'self' blob: ${api_base_url} https://${base_domain} https://*.${base_domain} ${socket_csp} https://*.r2.cloudflarestorage.com https://images.pexels.com https://cloudflareinsights.com https://www.google.com; form-action 'self'; frame-src 'self' https://*.${base_domain} ${preview_frame_csp} ${store_frame_csp} https://www.youtube.com https://www.google.com https://recaptcha.google.com"
upgrade=""
hsts='add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;'
if [ "${https_only}" = "false" ]; then
  hsts=""
else
  upgrade="; upgrade-insecure-requests"
fi

cat > /tmp/security-headers.conf <<EOF
add_header Content-Security-Policy "${csp}; frame-ancestors *${upgrade}" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
${hsts}
EOF

# The build also puts a CSP <meta> tag in the HTML (vite.config.ts), made from
# build-time values. Browsers enforce it alongside the header, so a stale one
# blocks anything only the runtime config allows (e.g. a self-hosted media
# origin). Rewrite it to the runtime policy; frame-ancestors is ignored in meta.
meta_csp="$(printf '%s' "${csp}${upgrade}" | sed -e "s/'/\&#39;/g" -e 's/[&|\\]/\\&/g')"
for html in /usr/share/nginx/html/*.html; do
  [ -f "${html}" ] || continue
  sed -i -E "s|(<meta http-equiv=\"Content-Security-Policy\" content=\")[^\"]*(\")|\\1${meta_csp}\\2|" "${html}"
done

# The service worker (vite-plugin-pwa) precaches index.html under a build-time
# revision and serves every navigation from that copy. index.html was just
# rewritten, so stamp its real hash into sw.js: the changed sw.js makes browsers
# install the new worker and refetch index.html. Without this they keep the
# copy cached from an earlier container, CSP and all.
sw=/usr/share/nginx/html/sw.js
if [ -f "${sw}" ] && [ -f /usr/share/nginx/html/index.html ]; then
  index_rev="$(md5sum /usr/share/nginx/html/index.html | cut -d' ' -f1)"
  sed -i -E "s|(\{url:\"index.html\",revision:\")[^\"]*(\")|\\1${index_rev}\\2|" "${sw}"
  if ! grep -q "{url:\"index.html\",revision:\"${index_rev}\"}" "${sw}"; then
    echo "warning: could not update the index.html revision in sw.js; browsers may keep a stale index.html" >&2
  fi
fi
