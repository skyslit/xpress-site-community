import { ObjectId } from 'mongodb';
import { xpressSecurity } from '@skyslit/xpress-defense';
import { getDb } from '../../db';

/**
 * Creates a session for an already-verified user and builds the login response
 * every sign-in method returns (OTP and standalone password alike), so clients
 * handle one shape.
 */
export async function createLoginResponse(
    email: string,
    deviceType: 'web' | 'app',
    deviceName: string,
) {
    const user: any = await xpressSecurity.userSession.createUserIfNotExists(email);
    const session = await xpressSecurity.userSession.createUserSession(email, 'email', deviceType, deviceName);

    // getSiteAccesses covers both site_user_roles (invited members) and legacy sites.access (owners).
    const siteObjectIds = (await xpressSecurity.acl.getSiteAccesses(String(user._id)))
        .map((access) => access.siteId)
        .filter((siteId) => ObjectId.isValid(siteId) && siteId.length === 24)
        .map((siteId) => ObjectId.createFromHexString(siteId));

    const defaultSite = siteObjectIds.length === 0
        ? null
        : await getDb().collection('sites').findOne(
            { _id: { $in: siteObjectIds }, isDeleted: { $ne: true } },
            { projection: { _id: 1 }, sort: { createdAt: -1 } },
        );

    return {
        message: 'Login successful',
        user: {
            _id: user._id,
            email: user.email,
            roles: user.roles,
            hasOnboarded: user?.hasOnboarded || false,
            isVerified: true,
            directSeller: user?.directSeller || false,
            defaultSite: defaultSite ? String(defaultSite._id) : null,
            socialFeatureEnabled: user?.socialFeatureEnabled || false,
            metaCommerceFeatureEnabled: user?.metaCommerceFeatureEnabled || false,
            nextReviewPromptOn: user?.nextReviewPromptOn,
        },
        token: session.accessToken,
        refreshToken: session.refreshToken,
    };
}
