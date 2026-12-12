import fs from 'fs'
import path from 'path'
import { CookieOptions, NextFunction, Request, Response, Router } from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getRequestSource } from './utils/get-request-source'
import { setCookieGatedNoStore } from './utils/cookie-gated-cache'
import { getSiteFromHost } from './repo'
import { verifyScryptPassword } from './scrypt-password'
import { runWithRequestContext } from './request-context'
import { logCaught } from './lib/story-log'
import { escapeHtml, escapeHtmlAttr } from './renderer-utils/render-markdown'

const UNLOCK_COOKIE_NAME = 'store_closed_unlock'
const UNLOCK_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000
const RATE_LIMIT_MAX_ATTEMPTS = 20
const DEFAULT_CLOSED_MESSAGE =
  'Our website is currently undergoing scheduled maintenance. We appreciate your patience and will be back soon!'
const GUARD_TEMPLATE_PATH = path.join(
  process.cwd(),
  'static',
  'store-temporarily-closed.html',
)

let guardTemplateHtml = ''

export const storeClosedUnlockRouter = Router()

const unlockBodySchema = z.object({
  password: z
    .string()
    .transform((value) => value.trim())
    .pipe(z.string().min(1)),
})

type UnlockAttempt = { count: number; resetAt: number }
const unlockAttempts = new Map<string, UnlockAttempt>()

function getUnlockCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: UNLOCK_MAX_AGE_MS,
  }
}

function closedMessage(site: any): string {
  const message = site?.temporarilyClosed?.message
  return typeof message === 'string' && message.trim()
    ? message.trim()
    : DEFAULT_CLOSED_MESSAGE
}

function passwordVersion(site: any): string {
  const updatedAt = site?.temporarilyClosed?.passwordUpdatedAt
  return updatedAt ? new Date(updatedAt).toISOString() : ''
}

function isAllowlistedPath(req: Request): boolean {
  const reqPath = req.path || ''
  return (
    reqPath.startsWith('/public/') ||
    reqPath.startsWith('/assets/') ||
    reqPath.startsWith('/plugins/') ||
    reqPath === '/robots.txt' ||
    reqPath === '/sitemap.xml' ||
    reqPath === '/llms.txt'
  )
}

function wantsJson(req: Request): boolean {
  return (
    String(req.headers.accept || '').includes('application/json') ||
    req.path.startsWith('/store/')
  )
}

function checkRateLimit(req: Request, siteId: string): boolean {
  const ip =
    (typeof req.headers['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
      : '') ||
    req.ip ||
    'unknown'
  const key = `${siteId}:${ip}`
  const now = Date.now()
  const entry = unlockAttempts.get(key)
  if (!entry || entry.resetAt <= now) {
    unlockAttempts.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS })
    return true
  }
  if (entry.count >= RATE_LIMIT_MAX_ATTEMPTS) return false
  entry.count += 1
  return true
}

async function hasValidUnlockCookie(req: Request, site: any): Promise<boolean> {
  const token = req.cookies?.[UNLOCK_COOKIE_NAME]
  if (typeof token !== 'string' || !token.trim()) return false

  try {
    const verified = await xpressSecurity.userSession.validateMetadataToken(token)
    return (
      verified?.metadata?.purpose === 'store_closed_unlock' &&
      String(verified?.metadata?.siteId) === String(site._id) &&
      String(verified?.metadata?.pwdUpdatedAt || '') === passwordVersion(site)
    )
  } catch {
    return false
  }
}

function renderGuardPage(site: any): string {
  if (!guardTemplateHtml) {
    guardTemplateHtml = fs.readFileSync(GUARD_TEMPLATE_PATH, 'utf-8')
  }

  const storeName = String(site.companyName || site.title || 'This store')
  const logoUrl = String(site.logoUrl || '').trim()
  const contactEmail = String(site.contactEmail || '').trim()
  const contactPhone = String(site.contactPhone || '').trim()

  const logoHtml = logoUrl
    ? `<img class="brand-logo" src="${escapeHtmlAttr(logoUrl)}" alt="${escapeHtmlAttr(storeName)}" />`
    : `<span class="brand-name">${escapeHtml(storeName)}</span>`

  const contactParts: string[] = []
  if (contactEmail) {
    contactParts.push(
      `<a class="contact-link" href="mailto:${escapeHtmlAttr(contactEmail)}">${escapeHtml(contactEmail)}</a>`,
    )
  }
  if (contactPhone) {
    const phoneHref = contactPhone.replace(/[^\d+]/g, '')
    contactParts.push(
      `<a class="contact-link" href="tel:${escapeHtmlAttr(phoneHref)}">${escapeHtml(contactPhone)}</a>`,
    )
  }
  const contactHtml = contactParts.length
    ? `<div class="contact">${contactParts.join('')}</div>`
    : ''

  return guardTemplateHtml
    .replace(/__STORE_NAME__/g, escapeHtml(storeName))
    .replace(/__LOGO_HTML__/g, logoHtml)
    .replace(/__MESSAGE__/g, escapeHtml(closedMessage(site)))
    .replace(/__CONTACT_HTML__/g, contactHtml)
}

storeClosedUnlockRouter.post(
  '/store/temporarily-closed/unlock',
  async (req: Request, res: Response) => {
    try {
      const { host } = getRequestSource(req)
      const site = await getSiteFromHost(host)
      if (!site) {
        return res.status(404).json({ error: 'Site not found' })
      }
      if (site.temporarilyClosed?.enabled !== true) {
        return res.json({ success: true, message: 'Store is open' })
      }
      if (!checkRateLimit(req, String(site._id))) {
        return res.status(429).json({ error: 'Too many attempts. Try again later.' })
      }

      const parsed = unlockBodySchema.safeParse(req.body ?? {})
      if (!parsed.success) {
        return res.status(400).json({ error: 'Password is required' })
      }

      const ok = await verifyScryptPassword(
        parsed.data.password,
        site.temporarilyClosed?.passwordHash,
      )
      if (!ok) {
        return res.status(401).json({ error: 'Incorrect password' })
      }

      const token = await xpressSecurity.userSession.createMetadataToken(
        {
          purpose: 'store_closed_unlock',
          siteId: String(site._id),
          pwdUpdatedAt: passwordVersion(site),
        },
        '7d',
      )
      res.cookie(UNLOCK_COOKIE_NAME, token, getUnlockCookieOptions())
      setCookieGatedNoStore(res)
      return res.json({ success: true, message: 'Store unlocked' })
    } catch (error) {
      logCaught('Store closed unlock failed', error)
      return res.status(500).json({ error: 'Failed to unlock store' })
    }
  },
)

export async function storeClosedGuardMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { host } = getRequestSource(req)

    if (isAllowlistedPath(req)) {
      return next()
    }

    const site = await getSiteFromHost(host)
    if (!site || site.temporarilyClosed?.enabled !== true) {
      return runWithRequestContext(
        { host, site, storeClosedPrivateMode: false },
        () => next(),
      )
    }

    if (await hasValidUnlockCookie(req, site)) {
      return runWithRequestContext(
        { host, site, storeClosedPrivateMode: true },
        () => next(),
      )
    }

    if (wantsJson(req)) {
      return res.status(403).json({
        error: 'store_temporarily_closed',
        message: closedMessage(site),
      })
    }

    setCookieGatedNoStore(res)
    return res.status(200).type('html').send(renderGuardPage(site))
  } catch (error) {
    logCaught('Store closed guard failed', error)
    return res.status(500).send('Internal Server Error')
  }
}
