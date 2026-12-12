function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
}

function layout(title: string, body: string): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f7f7f7; color: #111; }
    main { max-width: 420px; margin: 0 auto; padding: 28px 20px 40px; }
    h1 { font-size: 22px; font-weight: 600; margin: 0 0 8px; }
    p { font-size: 15px; line-height: 1.45; color: #444; margin: 0 0 16px; }
    form { display: flex; flex-direction: column; gap: 14px; }
    label { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 600; }
    input, select { font: inherit; font-weight: 400; font-size: 16px; padding: 12px; border: 1px solid #ddd; border-radius: 10px; background: #fff; }
    button { font: inherit; font-weight: 600; font-size: 16px; color: #fff; background: #00b37a; border: 0; border-radius: 10px; padding: 14px 16px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
    button:disabled { background: #8ed9bf; cursor: default; }
    .card { background: #fff; border: 1px solid #eee; border-radius: 16px; padding: 22px 18px 18px; }
    .plain { margin: 0; color: #111; font-size: 17px; line-height: 1.45; }
    .banner { background: #fef2f2; border: 1px solid #f3c1bc; border-radius: 12px; padding: 12px 14px; }
    .banner-title { margin: 0 0 4px; color: #9b1c1c; font-size: 14px; font-weight: 600; line-height: 1.4; }
    .banner-body { margin: 0; color: #7f1d1d; font-size: 14px; line-height: 1.45; }
    .check { width: 56px; height: 56px; border-radius: 50%; background: #16a34a; display: flex; align-items: center; justify-content: center; margin-bottom: 16px; }
    .success h1 { margin-bottom: 8px; }
    .success p { margin: 0; }
    .pending { margin: 0; text-align: center; color: #00b37a; font-size: 14px; font-weight: 600; }
    .pending[hidden] { display: none; }
    .spinner { width: 16px; height: 16px; border: 2px solid rgba(255,255,255,.45); border-top-color: #fff; border-radius: 50%; display: inline-block; animation: spin .7s linear infinite; }
    .spinner[hidden] { display: none; }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <main>${body}</main>
</body>
</html>`
}

export function renderInvalidLink(): string {
    return layout(
        'Invalid link',
        `<section class="card">
  <p class="plain">This link is invalid. Go back and open Connect again.</p>
</section>`,
    )
}

export function renderExpiredLink(): string {
    return layout(
        'Expired link',
        `<section class="card">
  <p class="plain">This link has expired. Go back and open Connect again.</p>
</section>`,
    )
}

export function renderNotConfigured(): string {
    return layout(
        'Cashfree',
        '<h1>Cashfree connect is not configured</h1><p>The connect secret is missing on this server.</p>',
    )
}

export function renderConnected(): string {
    return layout(
        'Cashfree connected',
        `<section class="card success">
  <div class="check" aria-hidden="true">
    <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M5 12.5 9.2 16.7 19 7.5"/>
    </svg>
  </div>
  <h1>Cashfree is connected</h1>
  <p>Customers can pay with Cashfree at checkout. You can go back.</p>
</section>`,
    )
}

export function renderPaymentMessage(title: string, body: string): string {
    return layout(
        title,
        `<section class="card">
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(body)}</p>
</section>`,
    )
}

export function renderCheckoutPage(input: { sessionId: string; mode: 'sandbox' | 'production' }): string {
    const sessionId = JSON.stringify(input.sessionId)
    const mode = JSON.stringify(input.mode)
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Complete Payment</title>
  <script src="https://sdk.cashfree.com/js/v3/cashfree.js"></script>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f7f7f7; color: #111; }
    main { max-width: 420px; margin: 48px auto; padding: 0 20px; text-align: center; }
    p { color: #444; }
  </style>
</head>
<body>
  <main>
    <h1>Complete Payment</h1>
    <p>Redirecting to Cashfree...</p>
  </main>
  <script>
    const cashfree = Cashfree({ mode: ${mode} });
    cashfree.checkout({
      paymentSessionId: ${sessionId},
      redirectTarget: "_self",
    });
  </script>
</body>
</html>`
}

export function renderConnectForm(input: {
    siteId: string
    ts: string
    verify: string
    clientId: string
    clientSecret: string
    environment: 'sandbox' | 'production'
    error: { title: string; body: string } | null
}): string {
    const action = escapeHtml(
        `/pgs/in/cashfree/connect?siteId=${encodeURIComponent(input.siteId)}&ts=${encodeURIComponent(input.ts)}&verify=${encodeURIComponent(input.verify)}`,
    )
    const error = input.error
        ? `<div class="banner" role="alert">
    <p class="banner-title">${escapeHtml(input.error.title)}</p>
    <p class="banner-body">${escapeHtml(input.error.body)}</p>
  </div>`
        : ''
    const sandboxSelected = input.environment === 'sandbox' ? ' selected' : ''
    const productionSelected = input.environment === 'production' ? ' selected' : ''
    return layout(
        'Connect Cashfree',
        `<section class="card">
  <h1>Connect Cashfree</h1>
  <p>Enter the App ID and secret key from your Cashfree dashboard.</p>
  <form id="connect-form" method="post" action="${action}">
    ${error}
    <label>App ID
      <input name="clientId" autocomplete="off" value="${escapeHtml(input.clientId)}" />
    </label>
    <label>Secret key
      <input name="clientSecret" type="password" autocomplete="off" value="${escapeHtml(input.clientSecret)}" />
    </label>
    <label>Environment
      <select name="environment">
        <option value="production"${productionSelected}>Production</option>
        <option value="sandbox"${sandboxSelected}>Sandbox</option>
      </select>
    </label>
    <button id="connect-button" type="submit">
      <span class="spinner" hidden></span>
      <span class="label">Connect</span>
    </button>
    <p id="connect-pending" class="pending" hidden>Checking your Cashfree account</p>
  </form>
</section>
<script>
  const form = document.getElementById('connect-form');
  const button = document.getElementById('connect-button');
  const pending = document.getElementById('connect-pending');
  let submitting = false;
  form.addEventListener('submit', (event) => {
    if (submitting) {
      event.preventDefault();
      return;
    }
    const clientId = form.elements.clientId.value.trim();
    const clientSecret = form.elements.clientSecret.value.trim();
    if (!clientId || !clientSecret) return;
    event.preventDefault();
    submitting = true;
    button.disabled = true;
    button.querySelector('.label').textContent = 'Connecting...';
    button.querySelector('.spinner').hidden = false;
    pending.hidden = false;
    for (const input of form.querySelectorAll('input, select')) input.disabled = false;
    for (const input of form.querySelectorAll('input')) input.readOnly = true;
    requestAnimationFrame(() => {
      form.submit();
    });
  });
</script>`,
    )
}
