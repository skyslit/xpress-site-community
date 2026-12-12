/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string
  readonly VITE_BASE_DOMAIN: string
  readonly VITE_LOCAL_RENDERER_URL?: string
  readonly VITE_RECAPTCHA_SITE_KEY?: string
  readonly VITE_PUBLIC_ASSET_BASE_URL?: string
  readonly VITE_STORE_URL?: string
  readonly VITE_SOCKET_URL?: string
  readonly VITE_PDF_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

/** Injected at container start via /config.js so one image can serve test and prod. */
interface XpressWebRuntimeEnv {
  readonly VITE_API_BASE_URL: string
  readonly VITE_BASE_DOMAIN: string
  readonly VITE_RECAPTCHA_SITE_KEY?: string
  readonly VITE_PUBLIC_ASSET_BASE_URL?: string
  readonly VITE_STORE_URL?: string
  readonly VITE_SOCKET_URL?: string
  readonly VITE_PDF_URL?: string
}

interface Window {
  __XPRESS_WEB_ENV__?: XpressWebRuntimeEnv
  ReactNativeWebView?: {
    postMessage: (message: string) => void
  }
}
