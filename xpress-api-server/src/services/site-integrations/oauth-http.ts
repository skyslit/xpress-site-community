/** Shared HTML error page for public OAuth verify failures. */
export function oauthVerifyErrorHtml(opts: {
  title: string
  heading: string
  body: string
  innerError: string
}): string {
  const { title, heading, body, innerError } = opts
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0">
    <title>${title}</title>
    <style>
      body { background-color: #f8f9fa; margin: 0; padding: 0; font-family: Arial, sans-serif; }
      .error-container {
        background-color: #fff3cd; color: #856404; border: 1px solid #ffeeba;
        border-radius: 4px; padding: 16px; margin: 24px auto; max-width: 500px;
        font-size: 16px; box-sizing: border-box;
      }
      .error-title { display: block; font-size: 18px; margin-bottom: 8px; font-weight: bold; }
    </style>
  </head>
  <body>
    <div class="error-container">
      <span class="error-title">${heading}</span>
      <span>${body}</span>
      <div style="margin-top:10px;"><em>Inner error:</em> <span>${innerError}</span></div>
    </div>
  </body>
</html>`
}

export type OauthVerifyResult =
  | { kind: 'redirect'; redirectUri: string }
  | { kind: 'html'; status: number; html: string }
  | { kind: 'json'; status: number; body: { error: string } }
