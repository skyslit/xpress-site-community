import type { Response } from 'express'
import type { OauthVerifyResult } from '../../services/site-integrations/oauth-http'

export function sendOauthVerifyResult(res: Response, result: OauthVerifyResult) {
  if (result.kind === 'redirect') {
    return res.redirect(result.redirectUri)
  }
  if (result.kind === 'html') {
    return res.status(result.status).type('html').send(result.html)
  }
  return res.status(result.status).json(result.body)
}

export function queryString(
  value: unknown,
): string | null {
  return typeof value === 'string' ? value : null
}
