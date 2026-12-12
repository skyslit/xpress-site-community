import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { getConfig } from './config';
import { getTokenUsage, setTokenUsage } from './redis';
import { NormalizedEmail } from './utils';
import { getDb } from './db';

const MAX_TOKEN_USAGE = 5;
const IDENTITY_OTP_METADATA_COLLECTION = 'identity_otp_metadata';

export const TEST_USER_IDS: string[] = [];

export async function revokePreviousToken(previousToken: string): Promise<void> {
    try {
        let verifiedToken: any = await jwtVerify(previousToken, getConfig().encodedSecret);
        verifiedToken = verifiedToken.payload as any;
        
        const remainingSeconds = verifiedToken.exp! - Math.floor(Date.now() / 1000);
        
        const jti = verifiedToken.jti;
        if (!jti) {
            throw new Error('Internal: Invalid token.jti');
        }

        await setTokenUsage(jti, MAX_TOKEN_USAGE, Math.ceil(remainingSeconds));
    } catch (e) {
        console.error(e);
    }
}

export async function initiateIdentityVerification(userId: string, expiryIn: string = '10m', previousToken?: string, metadata?: Record<string, unknown>): Promise<{
    otp: string;
    token: string;
    userId: string;
    expiryIn: string;
}> {
    if (previousToken) {
        await revokePreviousToken(previousToken);
    }

    userId = String(userId).trim();

    if (!userId) {
        throw new Error('Invalid user ID');
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    let token: string = `${userId}:${otp}:${process.env.INTERNAL_SECRET_KEY}`;
    token = await bcrypt.hash(token, 12);

    const jti = crypto.randomUUID();
    const jwt = await new SignJWT({ userId, token })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime(expiryIn)
        .setJti(jti)
        .sign(getConfig().encodedSecret);

    if (metadata != null) {
        const db = await getDb();
        await db.collection(IDENTITY_OTP_METADATA_COLLECTION).insertOne({
            jti,
            metadata,
            createdAt: new Date()
        });
    }

    return {
        otp,
        token: jwt,
        userId,
        expiryIn
    };
}

export async function verifyIdentity(normalizedEmail: NormalizedEmail, otp: string, token: string, multiuse: boolean = false): Promise<{
    success: boolean;
    verified: boolean;
    message?: string;
    metadata?: Record<string, unknown>;
}> {
    let userId = normalizedEmail.email;
    try {
        if (!userId) {
            throw new Error('Internal: Invalid user ID');
        }

        let verifiedToken: any = await jwtVerify(token, getConfig().encodedSecret);
        verifiedToken = verifiedToken.payload as any;
        
        const remainingSeconds = verifiedToken.exp! - Math.floor(Date.now() / 1000);
        
        const jti = verifiedToken.jti;
        if (!jti) {
            throw new Error('Internal: Invalid token.jti');
        }

        let tokenUsage = 0;
        if (multiuse === false) {
            tokenUsage = await getTokenUsage(jti, Math.ceil(remainingSeconds));
    
            if (tokenUsage > MAX_TOKEN_USAGE) {
                return {
                    success: false,
                    verified: false,
                    message: 'Token usage limit reached. Please request a new OTP.'
                }
            }
        }

        const tokenBase = `${userId}:${otp}:${process.env.INTERNAL_SECRET_KEY}`;
        const isTokenValid = await bcrypt.compare(tokenBase, verifiedToken.token);

        if (!isTokenValid) {
            return {
                success: false,
                verified: false,
                message: `The OTP you provided is incorrect. Please double check the code and try again. You have ${MAX_TOKEN_USAGE - tokenUsage} attempt(s) left.`
            }
        }

        if (multiuse === false) {
            // Prevent further usage of the token after one successful verification
            await setTokenUsage(jti, MAX_TOKEN_USAGE, Math.ceil(remainingSeconds));
        }

        let metadata: Record<string, unknown> | undefined;
        try {
            const db = await getDb();
            const doc = await db.collection(IDENTITY_OTP_METADATA_COLLECTION).findOne({ jti });
            if (doc?.metadata != null) {
                metadata = doc.metadata as Record<string, unknown>;
            }
        } catch (e) {
            console.error(e);
        }

        return {
            success: true,
            verified: true,
            ...(metadata !== undefined ? { metadata } : {})
        };
    } catch (e) {
        console.error(e);
        return {
            success: false,
            verified: false,
            message: 'Invalid attempt'
        }
    }
}