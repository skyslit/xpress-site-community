/** Sticky banner while the HTTP layer is recovering from transport failures. */
export const NoInternetBanner = () => (
  <div
    role="status"
    aria-live="polite"
    className="pointer-events-none fixed inset-x-0 top-0 z-100 flex justify-center p-3"
  >
    <div className="pointer-events-auto flex max-w-md items-center gap-3 rounded-lg border border-border bg-background px-4 py-3 shadow-md">
      <div
        className="size-4 shrink-0 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground"
        aria-hidden
      />
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">Connecting to Xpress Cloud…</p>
        <p className="text-xs text-muted-foreground">We&apos;ll wait until we&apos;re back online</p>
      </div>
    </div>
  </div>
)
