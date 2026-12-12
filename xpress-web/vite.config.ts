import path from 'node:path'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * Injected on build only. In dev, Vite's HMR client and the React Refresh
 * preamble are inline scripts, which any policy worth having would block.
 *
 * frame-ancestors and X-Content-Type-Options are ignored in a meta tag, so the
 * production host must also send them via HTTP headers (see
 * docker-entrypoint.d/40-xpress-web-runtime.sh):
 *   Content-Security-Policy: frame-ancestors * (forms embed on customer sites)
 *   X-Content-Type-Options: nosniff
 *   Referrer-Policy: strict-origin-when-cross-origin
 *   Strict-Transport-Security: max-age=63072000; includeSubDomains
 */
const cspPlugin = (connectSrc: string, baseDomain: string): Plugin => ({
  name: 'xpress-csp',
  apply: 'build',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => ({
      html,
      tags: [
        {
          tag: 'meta',
          attrs: {
            'http-equiv': 'Content-Security-Policy',
            content: [
              "default-src 'self'",
              "base-uri 'self'",
              "object-src 'none'",
              [
                "media-src 'self' blob:",
                'https://static.xpress.site',
                ...(baseDomain ? [`https://cdn.${baseDomain}`] : []),
              ].join(' '),
              [
                "img-src 'self' data: blob:",
                ...(baseDomain ? [`https://cdn.${baseDomain}`] : []),
                'https://*.cdninstagram.com',
                'https://*.fbcdn.net',
                'https://*.instagram.com',
                'https://*.fbsbx.com',
                'https://scontent.cdninstagram.com',
                'https://images.pexels.com',
                'https://i.ytimg.com',
              ].join(' '),
              "font-src 'self' data:",
              "style-src 'self' 'unsafe-inline'",
              "script-src 'self' https://static.cloudflareinsights.com https://www.google.com https://www.gstatic.com",
              "worker-src 'self'",
              [
                `connect-src 'self' blob: ${connectSrc}`,
                ...(baseDomain
                  ? [`https://${baseDomain}`, `https://*.${baseDomain}`, `wss://socket.${baseDomain}`]
                  : []),
                'https://*.r2.cloudflarestorage.com',
                'https://images.pexels.com',
                'https://cloudflareinsights.com',
                'https://www.google.com',
              ].join(' '),
              "form-action 'self'",
              [
                "frame-src 'self'",
                ...(baseDomain ? [`https://*.${baseDomain}`] : []),
                'https://www.youtube.com',
                'https://www.google.com',
                'https://recaptcha.google.com',
              ].join(' '),
              'upgrade-insecure-requests',
            ].join('; '),
          },
          injectTo: 'head-prepend',
        },
      ],
    }),
  },
})

/** Production builds load env from /config.js so one image can serve test and prod. */
const runtimeConfigPlugin = (): Plugin => ({
  name: 'xpress-runtime-config',
  apply: 'build',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => ({
      html,
      tags: [
        {
          tag: 'script',
          attrs: { src: '/config.js' },
          injectTo: 'head-prepend',
        },
      ],
    }),
  },
})

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const cspConnectSrc =
    env.VITE_DISABLE_CSP_META === 'true' || !env.VITE_API_BASE_URL?.trim()
      ? null
      : new URL(env.VITE_API_BASE_URL).origin

  return {
    plugins: [
      react(),
      babel({ presets: [reactCompilerPreset()] }),
      tailwindcss(),
      runtimeConfigPlugin(),
      ...(cspConnectSrc ? [cspPlugin(cspConnectSrc, env.VITE_BASE_DOMAIN ?? '')] : []),
      VitePWA({
        registerType: 'autoUpdate',
        manifest: {
          name: 'Xpress',
          short_name: 'Xpress',
          start_url: '/',
          display: 'standalone',
          theme_color: '#1a1a1a',
          background_color: '#1a1a1a',
          icons: [
            { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          ],
        },
        workbox: {
          navigateFallback: '/index.html',
          // Self-hosted installs serve server pages on this origin: the payment/
          // shipping plugins (/pgs/, /shipping/) and the PDF service (/_xpress/pdf/).
          // They must reach the server, not the SPA.
          navigateFallbackDenylist: [/^\/config\.js$/, /^\/(pgs|shipping|_xpress)\//],
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: (id: string) => {
            if (!id.includes('node_modules')) return
            if (/[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) {
              return 'react-vendor'
            }
            if (id.includes('@tanstack')) return 'query'
            if (/react-hook-form|@hookform|[\\/]zod[\\/]/.test(id)) return 'forms'
          },
        },
      },
    },
  }
})
