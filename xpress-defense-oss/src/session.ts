import { ObjectId } from "mongodb";
import { getConfig } from "./config";
import { getDb } from "./db";
import { SignJWT, jwtVerify } from 'jose';
import { getRedisClient } from "./redis";
import ms from 'ms';
import { normalizeEmail } from "./utils";
import { getSiteAccesses } from "./access-control";

const REFRESH_TOKEN_EXPIRY_IN = '7d';
const ACCESS_TOKEN_EXPIRY_IN = '15m';

type UserSession = {
    _id?: any
    userId: string;
    deviceName: string;
    deviceType: 'n/a' | 'web' | 'app'
    createdAt: Date;
    isRevoked: boolean;
}

type UserSessionCreds = {
    accessToken: string;
    refreshToken: string;
}

export async function createUserIfNotExists(userId: string, userIdField: 'email' = 'email') {
    userId = normalizeEmail(userId).email;
    const db = await getDb();
    const usersCollection = db.collection('users');
    const user = await usersCollection.updateOne({ 
        [userIdField]: userId
    }, { 
        $setOnInsert: {
            isVerified: true,
            roles: ['USER'],
            hasOnboarded: false,
            createdAt: new Date(),
            attestedBy: 'xp-def'
        }
    }, { 
        upsert: true
    });

    return await usersCollection.findOne({ [userIdField]: userId  });
}

export async function createUserSession(userId: string, userIdField: 'email' = 'email', deviceType: 'n/a' | 'web' | 'app' = 'n/a', deviceName: string = 'Not available'): Promise<UserSession & UserSessionCreds> {
    userId = normalizeEmail(userId).email;
    const db = await getDb();
    const usersCollection = db.collection('users');
    const user = await usersCollection.findOne({ [userIdField]: userId });

    if (!user) {
        throw new Error('User not found');
    }

    if (user.loginBlocked === true) {
        throw new Error('User is blocked from logging in.');
    }

    let sessionObj: UserSession = {
        userId: user._id.toString(),
        deviceType,
        deviceName,
        createdAt: new Date(),
        isRevoked: false,
    }

    const session = await db.collection('user_secure_sessions').insertOne(sessionObj);
    const sessionId = session.insertedId.toString();

    let sessionCreds: UserSessionCreds = await issueTokens(sessionId, user._id.toString());

    return {
        ...sessionObj,
        ...sessionCreds,
    };
}

async function issueAccessToken(opts: {
    userId: string;
    sessionId: string;
    user: any;
}, tokenExpiryIn: string = ACCESS_TOKEN_EXPIRY_IN): Promise<string> {
    const { userId, sessionId, user } = opts;

    if (!user.email || !user.roles) {
        throw new Error('User data is incomplete');
    }

    return await new SignJWT({ 
        type: 'access_token',
        userId, 
        sessionId,
        email: user.email,
        roles: user.roles,
        firstName: user.firstName,
        lastName: user.lastName,
        siteAccesses: await getSiteAccesses(userId)
    })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt(new Date())
        .setExpirationTime(tokenExpiryIn)
        .setJti(crypto.randomUUID()) 
        .sign(getConfig().encodedSecret)
} 

async function issueTokens(sessionId: string, userId: string, reuseRefreshToken: string | null = null) {
    if (reuseRefreshToken === null) {
        await invalidateRefreshToken(sessionId, false);
    } else {
        await invalidateAccessToken(sessionId);
    }

    const db = await getDb();
    const userCollection = db.collection('users');
    const user = await userCollection.findOne({ _id: ObjectId.createFromHexString(userId) });

    if (!user) {
        throw new Error('User not found');
    }

    if (user.loginBlocked === true) {
        throw new Error('User is blocked from logging in.');
    }

    const session = await db.collection('user_secure_sessions').findOne({ _id: ObjectId.createFromHexString(sessionId) });
    if (!session || session?.isRevoked === true) {
        throw new Error('Session is revoked');
    }

    const tokenIssuedAt = new Date();

    let sessionCreds: UserSessionCreds = {
        refreshToken: reuseRefreshToken || await new SignJWT({ type: 'refresh_token', userId, sessionId })
            .setProtectedHeader({ alg: 'HS256' })
            .setIssuedAt(tokenIssuedAt)
            .setExpirationTime(REFRESH_TOKEN_EXPIRY_IN)
            .setJti(crypto.randomUUID()) 
            .sign(getConfig().encodedSecret),

        accessToken: await issueAccessToken({ userId, sessionId, user }),
    }

    await db.collection('user_secure_sessions').updateOne({ _id: ObjectId.createFromHexString(sessionId) }, { $set: { latestTokenIssuedAt: tokenIssuedAt } });

    return sessionCreds;
}

export async function reissueTokens(refreshToken: string, onlyGenerateAccessToken: boolean = false) {
    const verifiedToken = await validateRefreshToken(refreshToken);
    if (!verifiedToken) {
        throw new Error('Invalid refresh token');
    }

    return await issueTokens(verifiedToken.sessionId, verifiedToken.userId, onlyGenerateAccessToken === true ? refreshToken : null);
}

export async function issueShortLivedToken(userId: string) {
    const db = await getDb();
    const userCollection = db.collection('users');
    const user = await userCollection.findOne({ _id: ObjectId.createFromHexString(userId) });

    if (!user) {
        throw new Error('User not found');
    }

    return await issueAccessToken({ userId, sessionId: '<no-session-id>', user }, '3m');
}

export async function createMetadataToken(
    metadata: Record<string, unknown>,
    expiryIn: string = ACCESS_TOKEN_EXPIRY_IN
): Promise<string> {
    return await new SignJWT({
        type: 'metadata_token',
        metadata,
    })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime(expiryIn)
        .setJti(crypto.randomUUID())
        .sign(getConfig().encodedSecret);
}

export async function validateMetadataToken(token: string): Promise<{
    metadata: Record<string, unknown>;
    tokenExpiry: Date;
} | null> {
    try {
        token = decodeURIComponent(token);
        if (token.startsWith('Bearer ')) {
            token = token.split(' ')[1];
        }

        let verifiedToken: any = await jwtVerify(token, getConfig().encodedSecret);
        verifiedToken = verifiedToken.payload as any;

        if (verifiedToken.type !== 'metadata_token') {
            throw new Error('Invalid token type');
        }

        return {
            metadata: (verifiedToken.metadata ?? {}) as Record<string, unknown>,
            tokenExpiry: new Date(verifiedToken.exp * 1000)
        };
    } catch (e) {
        console.error(e);
        return null;
    }
}

export async function validateAccessToken(token: string): Promise<{
    userId: string;
    sessionId: string;
    email: string;
    roles: string[];
    firstName: string;
    lastName: string;
    siteAccesses: Array<{
        siteId: string,
        roles: Array<string>
    }>;
    tokenExpiry: Date;
}> {
    try {
        token = decodeURIComponent(token);
        if (token.startsWith('Bearer ')) {
            token = token.split(' ')[1];
        }

        let verifiedToken: any = await jwtVerify(token, getConfig().encodedSecret);
        verifiedToken = verifiedToken.payload as any;

        if (verifiedToken.type !== 'access_token') {
            throw new Error('Invalid token type');
        }

        const redisClient = await getRedisClient();
        const invalidatedAt = await redisClient.get(`access_token:invalidated:${verifiedToken.sessionId}`);

        if (invalidatedAt) {
            if (invalidatedAt > verifiedToken.iat) {
                return null;
            }
        }

        return {
            userId: verifiedToken.userId,
            sessionId: verifiedToken.sessionId,
            email: verifiedToken.email,
            roles: verifiedToken.roles,
            firstName: verifiedToken.firstName,
            lastName: verifiedToken.lastName,
            siteAccesses: verifiedToken.siteAccesses,
            tokenExpiry: new Date(verifiedToken.exp * 1000)
        };
    } catch (e) {
        console.error(e);
        return null;
    }
}

export async function validateRefreshToken(token: string): Promise<{
    userId: string;
    sessionId: string;
    tokenExpiry: Date;
}> {
    try {
        token = decodeURIComponent(token);
        if (token.startsWith('Bearer ')) {
            token = token.split(' ')[1];
        }

        let verifiedToken: any = await jwtVerify(token, getConfig().encodedSecret);
        verifiedToken = verifiedToken.payload as any;

        if (verifiedToken.type !== 'refresh_token') {
            throw new Error('Invalid token type');
        }

        const redisClient = await getRedisClient();
        const invalidatedAt = await redisClient.get(`refresh_token:invalidated:${verifiedToken.sessionId}`);

        if (invalidatedAt) {
            if (invalidatedAt > verifiedToken.iat) {
                return null;
            }
        }

        return {
            userId: verifiedToken.userId,
            sessionId: verifiedToken.sessionId,
            tokenExpiry: new Date(verifiedToken.exp * 1000)
        };
    } catch (e) {
        console.error(e);
        return null;
    }
}

export async function invalidateAccessTokenByUserId(userId: string) {
    const db = await getDb();
    const sessions = await db.collection('user_secure_sessions').find({ userId, isRevoked: false }, { projection: { _id: 1 } }).toArray();
    for (const session of sessions) {
        try {
            await invalidateAccessToken(String(session._id));
        } catch (e) {
            console.error(e);
        }
    }
}

export async function invalidateAccessToken(sessionId: string) {
    const redisClient = await getRedisClient();
    await redisClient.set(
        `access_token:invalidated:${sessionId}`,
        Math.floor(Date.now() / 1000),
        { EX: Math.floor(ms(ACCESS_TOKEN_EXPIRY_IN) / 1000) }
    );

    return true;
}

export async function invalidateRefreshToken(sessionId: string, shouldRevokeSession: boolean = true) {
    const redisClient = await getRedisClient();
    const db = await getDb();

    await redisClient.set(
        `access_token:invalidated:${sessionId}`,
        Math.floor(Date.now() / 1000),
        { EX: Math.floor(ms(ACCESS_TOKEN_EXPIRY_IN) / 1000) }
    );

    await redisClient.set(
        `refresh_token:invalidated:${sessionId}`,
        Math.floor(Date.now() / 1000),
        { EX: Math.floor(ms(REFRESH_TOKEN_EXPIRY_IN) / 1000) }
    );

    if (shouldRevokeSession === true) {
        await db.collection('user_secure_sessions').updateOne({ _id: ObjectId.createFromHexString(sessionId) }, { $set: { isRevoked: true } });
    }

    return true;
}

export async function revokeSessionByToken(token: string): Promise<boolean> {
    let verifiedToken: any = await jwtVerify(token, getConfig().encodedSecret, {
        clockTolerance: Number.MAX_SAFE_INTEGER,
    });

    verifiedToken = verifiedToken?.payload as any;

    if (!verifiedToken) {
        return false;
    }

    const sessionId = verifiedToken.sessionId;
    if (!sessionId) {
        return false;
    }

    return await invalidateRefreshToken(sessionId, true);
}