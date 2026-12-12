import { createHash, timingSafeEqual } from "node:crypto";
import { ObjectId } from "mongodb";
import { getDb } from "./db";
import { invalidateAccessTokenByUserId, validateAccessToken } from "./session";
import { match } from 'path-to-regexp';
import { extractApiKey, touchApiKeyLastUsed, validateApiKey, type ApiKeyPayload } from './api-keys';
import { applyRateLimitHeaders, consumeApiKeyRateLimit, type RateLimitInfo } from './rate-limit';

type SiteRoles = string;
type SiteAccessObj = {
    siteId: string,
    roles: Array<SiteRoles>
}

const ROLE_MAPPING_COLLECTION = 'site_user_roles'

export function getInternalSecretKey(): string {
    if (!process.env.INTERNAL_SECRET_KEY) {
        throw new Error('INTERNAL_SECRET_KEY is not available');
    }

    return process.env.INTERNAL_SECRET_KEY;
}

/**
 * Constant-time check of a caller-supplied internal key. Both sides are hashed first so the
 * comparison runs on equal-length buffers and leaks neither the key's content nor its length.
 */
export function verifyInternalSecretKey(secretKey: unknown): boolean {
    const expected = getInternalSecretKey();
    if (typeof secretKey !== 'string' || secretKey.length === 0) {
        return false;
    }

    const given = createHash('sha256').update(secretKey).digest();
    const actual = createHash('sha256').update(expected).digest();
    return timingSafeEqual(given, actual);
}

export async function getSiteAccesses(userId: string): Promise<SiteAccessObj[]> {
    const accesses: SiteAccessObj[] = [];
    const db = await getDb();
    const userCollection = db.collection('users');
    const user = await userCollection.findOne({ _id: ObjectId.createFromHexString(userId) });

    if (!user) {
        throw new Error('User not found');
    }

    const roleMappingCollection = db.collection(ROLE_MAPPING_COLLECTION);
    const roleMappings = await roleMappingCollection.find({ userId }).toArray();

    accesses.push(...roleMappings.map<SiteAccessObj>((role) => {
        return {
            siteId: role.siteId,
            roles: role.roles
        }
    }));

    // Site owners are still stored in sites.access[] by site creation.

    const sitesFromAccess = await db.collection('sites').find({
        $or: [
            { "access.email": user.email },
            { "access.userId": userId }
        ]
    }, { projection: { _id: 1, access: 1 } }).toArray();

    sitesFromAccess.forEach((site: any) => {
        const matchingAccess = site.access.find((acc: any) => acc.email === user.email || acc.userId === userId);

        if (!matchingAccess) {
            return false;
        }

        let existingRole = accesses.find((acc) => acc.siteId === String(site._id));

        if (!existingRole) {
            existingRole = {
                siteId: String(site._id),
                roles: []
            }

            accesses.push(existingRole);
        }

        if (!Array.isArray(existingRole?.roles)) {
            existingRole.roles = [];
        }

        if (!existingRole.roles.includes('owner')) {
            existingRole.roles.push('owner');
        }
    });

    return accesses;
}

type SiteUser = {
    userId: string;
    email: string | null;
    roles: Array<SiteRoles>;
}

function mergeSiteUserRoles(existing: Array<SiteRoles> | undefined, incoming: Array<SiteRoles>): Array<SiteRoles> {
    const roles = existing ? [...existing] : [];
    for (const role of incoming) {
        if (!roles.includes(role)) {
            roles.push(role);
        }
    }
    return roles;
}

export async function getSiteUsers(siteId: string): Promise<Array<SiteUser>> {
    const db = await getDb();
    const site: any = await db.collection('sites').findOne({ _id: ObjectId.createFromHexString(siteId) });

    if (!site) {
        throw new Error('Site not found');
    }

    const roleMappings = await db.collection(ROLE_MAPPING_COLLECTION).find({ siteId }).toArray();
    const accessEntries: any[] = Array.isArray(site.access) ? site.access : [];

    const userIds = new Set<string>();
    const emailsToResolve = new Set<string>();

    for (const mapping of roleMappings) {
        if (mapping.userId) {
            userIds.add(String(mapping.userId));
        }
    }

    for (const acc of accessEntries) {
        if (acc?.userId) {
            userIds.add(String(acc.userId));
        } else if (acc?.email && typeof acc.email === 'string' && acc.email.trim() !== '') {
            emailsToResolve.add(acc.email.trim());
        }
    }

    const userObjectIds = Array.from(userIds)
        .filter((id) => ObjectId.isValid(id))
        .map((id) => ObjectId.createFromHexString(id));

    const usersById = userObjectIds.length > 0
        ? await db.collection('users').find({ _id: { $in: userObjectIds } }).toArray()
        : [];

    const usersByEmail = emailsToResolve.size > 0
        ? await db.collection('users').find({ email: { $in: Array.from(emailsToResolve) } }).toArray()
        : [];

    const userDocById = new Map<string, any>();
    const userDocByEmail = new Map<string, any>();

    for (const user of [...usersById, ...usersByEmail]) {
        userDocById.set(String(user._id), user);
        if (user.email) {
            userDocByEmail.set(String(user.email), user);
        }
    }

    const usersBySite = new Map<string, SiteUser>();

    const upsertUser = (userId: string, email: string | null, roles: Array<SiteRoles>) => {
        const existing = usersBySite.get(userId);
        const mergedRoles = mergeSiteUserRoles(existing?.roles, roles);
        if (mergedRoles.length < 1) {
            return;
        }

        usersBySite.set(userId, {
            userId,
            email: existing?.email || email || null,
            roles: mergedRoles
        });
    };

    for (const mapping of roleMappings) {
        const userId = mapping.userId ? String(mapping.userId) : '';
        if (!userId) {
            continue;
        }

        const roles = Array.isArray(mapping.roles) ? mapping.roles.filter(Boolean) as Array<SiteRoles> : [];
        const user = userDocById.get(userId);
        upsertUser(userId, user?.email ? String(user.email) : null, roles);
    }

    for (const acc of accessEntries) {
        let userId = acc?.userId ? String(acc.userId) : '';
        const accessEmail = acc?.email && typeof acc.email === 'string' && acc.email.trim() !== ''
            ? acc.email.trim()
            : null;

        if (!userId && accessEmail) {
            const user = userDocByEmail.get(accessEmail);
            if (user) {
                userId = String(user._id);
            }
        }

        if (!userId) {
            continue;
        }

        const user = userDocById.get(userId);
        const email = user?.email ? String(user.email) : accessEmail;
        upsertUser(userId, email, ['owner']);
    }

    return Array.from(usersBySite.values());
}

export async function attachSiteRoles(siteId: string, userId: string, roles: Array<SiteRoles>) {
    const db = await getDb();
    const site = await db.collection('sites').findOne({ _id: ObjectId.createFromHexString(siteId) }, { projection: { _id: 1 } });

    if (!site) {
        throw new Error('Site not found');
    }

    const user = await db.collection('users').findOne({ _id: ObjectId.createFromHexString(userId) }, { projection: { _id: 1 } });
    if (!user) {
        throw new Error('User not found');
    }

    if (roles.length < 1) {
        throw new Error('At least one role is required');
    }

    const roleMappingCollection = db.collection(ROLE_MAPPING_COLLECTION);
    await roleMappingCollection.updateOne({
        userId,
        siteId,
    }, {
        $set: {
            updatedAt: new Date()
        },
        $addToSet: {
            roles: {
                $each: roles
            }
        },
        $setOnInsert: {
            createdAt: new Date()
        }
    }, { upsert: true });

    await invalidateAccessTokenByUserId(userId);

    return true;
}

export async function dettachSiteRoles(siteId: string, userId: string, rolesToRemove: Array<SiteRoles>) {
    const db = await getDb();
    const site = await db.collection('sites').findOne({ _id: ObjectId.createFromHexString(siteId) }, { projection: { _id: 1 } });

    if (!site) {
        throw new Error('Site not found');
    }

    const user = await db.collection('users').findOne({ _id: ObjectId.createFromHexString(userId) }, { projection: { _id: 1 } });
    if (!user) {
        throw new Error('User not found');
    }

    if (rolesToRemove.length < 1) {
        throw new Error('At least one role is required');
    }

    const roleMappingCollection = db.collection(ROLE_MAPPING_COLLECTION);
    await roleMappingCollection.updateOne({
        userId,
        siteId,
    }, {
        $set: {
            updatedAt: new Date()
        },
        $pullAll: { roles: rolesToRemove as never },
        $setOnInsert: {
            createdAt: new Date()
        }
    }, { upsert: true });

    await roleMappingCollection.deleteMany({
        siteId,
        userId,
        $or: [
            {
                roles: {
                    $size: 0
                }
            },
            {
                roles: {
                    $exists: false
                }
            }
        ]
    });

    await invalidateAccessTokenByUserId(userId);

    return true;
}

function extractSiteIdFromPathname(pathname: string): string[] | false {
    const siteIdMatches = Array.from(pathname.matchAll(/\/sites\/([^\/\s]+)/gi)).map(match => match[1]);
    if (siteIdMatches.length > 0) {
        return siteIdMatches.filter((id) => String(id).toLowerCase() !== 'store');
    }
    return false;
}

const SINGULAR_PARAMS = ['siteid', 'site_id', 'site'];
const PLURAL_PARAMS = ['siteids', 'site_ids', 'sites'];
export function exactIdsFromReq(req: { url: string, headers: any }, body?: any, formData?: any): {
    siteIds: string[],
    userId: string | null,
    userEmail: string | null,
} {
    let siteIds: any = {};
    let userId: string | null = null;
    let userEmail: string | null = null;
    let url = req?.url;

    if (url) {
        const u = new URL(url);
        const pathname = u.pathname;
        const siteIdsFromPathname = extractSiteIdFromPathname(pathname);
        if (Array.isArray(siteIdsFromPathname)) {
            siteIds = {
                ...siteIds,
                ...siteIdsFromPathname.reduce((acc, id) => {
                    acc[id] = true
                    return acc;
                }, {})
            };
        }

        u.searchParams.forEach((value, key) => {
            if (SINGULAR_PARAMS.includes(key.toLowerCase()) === true) {
                siteIds[value] = true;
            }

            if (PLURAL_PARAMS.includes(key.toLowerCase()) === true) {
                throw new Error('Input not supported by Xpress Defense system: siteids found');
            }
        });

        const run = (b: any) => Object.keys(b || {}).forEach((key) => {
            if (SINGULAR_PARAMS.includes(key.toLowerCase()) === true) {
                if (typeof b[key] === 'string') {
                    siteIds[b[key]] = true;
                } else if (Array.isArray(b[key])) {
                    b[key].forEach((id: string) => {
                        if (typeof id === 'string') {
                            siteIds[id] = true;
                        } else {
                            throw new Error('Input not supported by Xpress Defense system: unknown type of siteid');
                        }
                    });
                } else {
                    throw new Error('Input not supported by Xpress Defense system: unknown type of siteid');
                }
            }
        });

        run(body);
        run(formData);
    }

    let userIdMap: any = {};
    if (req?.headers?.['x-user-id']) {
        userIdMap[req.headers['x-user-id']] = true;
    }

    if (body?.userId) {
        userIdMap[body.userId] = true;
    }

    if (formData?.userId) {
        userIdMap[formData.userId] = true;
    }

    const userIds = Object.keys(userIdMap);
    if (userIds.length > 1) {
        throw new Error('Input not supported by Xpress Defense system: multiple user ids found');
    } else if (userIds.length === 1) {
        userId = userIds[0];
    }

    if (req?.headers?.['x-user-email']) {
        userEmail = req.headers['x-user-email'];
    }

    return {
        siteIds: Object.keys(siteIds),
        userId,
        userEmail
    };
}

export type AccessControlRule = {
    urlPath: string,
    match?: 'exact' | 'starts-with' | 'regexp',
    access: 'public' | 'authenticated' | 'authorized',
    methods?: Array<'get' | 'post' | 'put' | 'delete'>,
    requiredRoles?: Array<string>,
    /**
     * Lets a site API key (X-API-Key or Bearer xpk_…) satisfy this rule. Off by default: only
     * endpoints deliberately exposed to the public API opt in. Applies to 'authorized' rules only,
     * and never to rules that require nothing but the 'owner' role.
     */
    allowApiKey?: boolean
}

let matchers: any = {};
type AccessResult = {
    allowed: boolean;
    status?: number;
    message?: string
    tokenPayload?: {
        userId: string;
        sessionId: string;
        email: string;
        roles: string[];
        firstName: string;
        lastName: string;
        siteAccesses: Array<{
            siteId: string;
            roles: Array<string>;
        }>;
        tokenExpiry: Date;
    } | null
    /** Set instead of tokenPayload when a site API key authorised the request. */
    apiKeyPayload?: ApiKeyPayload | null
    /** API key requests only: the caller's rate-limit standing, for RateLimit-* headers. */
    rateLimit?: RateLimitInfo | null
    /** Set with status 429. */
    retryAfterSeconds?: number
}

function deny(result: AccessResult, status: number, message: string): AccessResult {
    result.allowed = false;
    result.status = status;
    result.message = message;
    return result;
}

async function checkApiKeyAccess(
    rule: AccessControlRule,
    rawKey: string,
    req: { url: string, headers: any },
    body: any,
    formData: any,
    result: AccessResult,
): Promise<AccessResult> {
    if (rule.allowApiKey !== true || rule.access !== 'authorized') {
        return deny(result, 403, 'API keys cannot be used for this resource');
    }

    const requiredRoles = rule.requiredRoles;
    if (requiredRoles && requiredRoles.length > 0 && requiredRoles.every((role) => role === 'owner')) {
        return deny(result, 403, 'API keys cannot be used for this resource');
    }

    const payload = await validateApiKey(rawKey);
    if (!payload) {
        return deny(result, 401, 'Invalid or expired API key');
    }

    const idsFromReq = exactIdsFromReq(req, body, formData);
    if (idsFromReq.userId || idsFromReq.userEmail) {
        return deny(result, 403, 'User identifiers are not accepted with an API key');
    }

    if (idsFromReq.siteIds.length < 1) {
        return deny(result, 400, 'Site ID is required to evaluate access');
    }

    const otherSite = idsFromReq.siteIds.find((siteId) => siteId !== payload.siteId);
    if (otherSite) {
        return deny(result, 403, `This API key cannot access site '${otherSite}'`);
    }

    const rateLimit = await consumeApiKeyRateLimit(payload);
    result.rateLimit = rateLimit.info;
    if (rateLimit.allowed === false) {
        result.retryAfterSeconds = rateLimit.retryAfterSeconds;
        return deny(result, 429, `Rate limit exceeded. Retry in ${rateLimit.retryAfterSeconds} seconds.`);
    }

    touchApiKeyLastUsed(payload.keyId);
    result.allowed = true;
    result.apiKeyPayload = payload;
    delete result.message;
    return result;
}

export async function checkAccess(accessControlRule: Array<AccessControlRule>, req: { url: string, headers: any, method: string }, body?: any, formData?: any): Promise<AccessResult> {
    let result: AccessResult = {
        allowed: false,
        message: 'This resource is protected',
        tokenPayload: null
    }

    const u = new URL(req.url);
    const pathname = u.pathname;

    const matchingRule = accessControlRule.find((rule) => {
        const reqMethod = String(req.method).toLowerCase();
        let methodMatching = Array.isArray(rule?.methods) ? reqMethod === 'head' || reqMethod === 'options' || rule.methods.includes(reqMethod as any) : true;
        
        if (rule.urlPath === '*') {
            return methodMatching;
        }

        let _matcher = matchers[rule.urlPath]; 
        if (!_matcher) {
            _matcher = match(rule.urlPath);
            matchers[rule.urlPath] = _matcher;
        }

        if (!rule.match) {
            rule.match = 'exact';
        }

        if (rule.match === 'regexp') {
            return _matcher(pathname) && methodMatching;
        } else if (rule.match === 'starts-with') {
            return pathname.startsWith(rule.urlPath) && methodMatching;
        } else {
            return (pathname === rule.urlPath) && methodMatching;
        }
    });

    if (matchingRule) {
        if (req.headers['x-internal-secret-key'] && verifyInternalSecretKey(req.headers['x-internal-secret-key'])) {
            result.allowed = true;
            delete result.message;

            return result;
        }

        if (matchingRule.access === 'public') {
            result.allowed = true;
            delete result.message;

            return result;
        }

        result.allowed = false;

        const rawApiKey = extractApiKey(req.headers);
        if (rawApiKey) {
            return checkApiKeyAccess(matchingRule, rawApiKey, req, body, formData, result);
        }

        const tokenPayload = await validateAccessToken(req.headers['authorization']);
        if (tokenPayload) {
            result.tokenPayload = tokenPayload;

            const userId = tokenPayload?.userId;
            const email = tokenPayload?.email;

            const idsFromReq = exactIdsFromReq(req, body, formData);

            if (idsFromReq.userId) {
                if (idsFromReq.userId !== userId) {
                    result.allowed = false;
                    result.message = 'Unauthorized user id';
                    result.status = 403;
                    return result;
                }
            }

            if (idsFromReq.userEmail) {
                if (idsFromReq.userEmail !== email) {
                    result.allowed = false;
                    result.message = 'Unauthorized user email';
                    result.status = 403;
                    return result;
                }
            }

            if (matchingRule.access === 'authorized') {
                const siteAccesses = tokenPayload?.siteAccesses;

                if (siteAccesses) {
                    if (idsFromReq.siteIds.length < 1) {
                        result.allowed = false;
                        result.message = 'Site ID is required to evaluate access';
                        return result;
                    }

                    for (const siteId of idsFromReq.siteIds) {
                        const access = siteAccesses.find((acc) => acc.siteId === siteId);
                        if (!access) {
                            result.allowed = false;
                            result.status = 403;
                            result.message = `You don't have enough privilege to access site '${siteId}'`;
                            return result;
                        }

                        if (access.roles.includes('owner')) {
                            result.allowed = true;
                            delete result.message;
                            return result;
                        }

                        const requiredRoles = matchingRule.requiredRoles;
                        if (!requiredRoles || requiredRoles.length < 1) {
                            result.allowed = true;
                            delete result.message;
                            return result;
                        }

                        if (
                            access.roles.includes('manager') &&
                            !requiredRoles.every((role) => role === 'owner')
                        ) {
                            result.allowed = true;
                            delete result.message;
                            return result;
                        }

                        if (access.roles.some((r) => requiredRoles.includes(r))) {
                            result.allowed = true;
                            delete result.message;
                            return result;
                        }

                        result.allowed = false;
                        result.status = 403;
                        result.message = `You don't have enough privilege to access site '${siteId}'`;
                        return result;
                    }
                } else {
                    result.allowed = false;
                    result.message = 'Site access could not be loaded';
                    return result;
                }
            } else if (matchingRule.access === 'authenticated') {
                result.allowed = true;
                delete result.message;

                return result;
            }
        } else {
            result.allowed = false;
            result.status = 401;
            result.message = 'Unauthorized';
        }
    }

    return result;
}

export const expressAuthMiddleware = (rules: AccessControlRule[]) => async (req: any, res: any, next: any) => {
    const url = new URL('http://localhost:9090' + req.url);
    const accessResult = await checkAccess(rules, {
        url: url.toString(),
        headers: req.headers,
        method: req.method
    }, req.body, req.body);

    applyRateLimitHeaders(res, accessResult);

    if (accessResult.allowed === true) {
        req.__xpressAccessResult = accessResult;
        next();
    } else {
        return res.status(accessResult.status || 401).json({ message: accessResult.message || 'Unauthorized' });
    }
}