/**
 * Password sign-in for self-hosted (STANDALONE_MODE) installs, where emailed
 * one-time codes are usually unavailable.
 *
 * - The first account is created once, through setup; a marker document with a
 *   fixed _id makes that atomic, so a second setup always fails.
 * - Recovery is by two security questions. Answers are hashed like passwords.
 * - Failed logins lock the account for 15 minutes after 5 tries; failed
 *   recoveries lock recovery for an hour after 5 tries (answers are far easier
 *   to guess than passwords).
 *
 * Credentials live on the user document under `standaloneAuth`. Sessions come
 * from xpress-defense exactly as for OTP sign-in.
 */
import { xpressSecurity } from '@skyslit/xpress-defense';
import { getDb } from '../../db';
import { createLoginResponse } from '../auth/login-response';
import { hashSecret, normalizeAnswer, verifyAgainstDummy, verifySecret } from './secret-hash';

export const SECURITY_QUESTIONS = [
    'What was the name of your first school?',
    'In which town or city were you born?',
    'What was the name of your first pet?',
    'What was the make and model of your first car?',
    'What was your childhood nickname?',
    'What is the name of the street you grew up on?',
    'What was the first concert you attended?',
] as const;

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;
export const ANSWER_MIN_LENGTH = 2;

const LOGIN_MAX_FAILURES = 5;
const LOGIN_LOCK_MS = 15 * 60 * 1000;
const RECOVERY_MAX_FAILURES = 5;
const RECOVERY_LOCK_MS = 60 * 60 * 1000;

const SETUP_MARKER_ID = 'owner';

export class StandaloneAuthError extends Error {
    constructor(message: string, readonly status: number) {
        super(message);
    }
}

type StandaloneAuth = {
    passwordHash: string;
    securityQuestions: Array<{ question: string; answerHash: string }>;
    passwordUpdatedAt: Date;
    loginFailures?: number;
    loginLockedUntil?: Date | null;
    recoveryFailures?: number;
    recoveryLockedUntil?: Date | null;
};

const users = () => getDb().collection('users');
const setupMarkers = () => getDb().collection<{ _id: string; email: string; createdAt: Date }>('standalone_setup');

function normalizeEmail(email: string): string {
    return xpressSecurity.utils.normalizeEmail(email).email;
}

function lockedMessage(until: Date): string {
    const minutes = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60000));
    return `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
}

async function findCredentialUser(email: string) {
    return users().findOne(
        { email, 'standaloneAuth.passwordHash': { $type: 'string' } },
        { projection: { _id: 1, email: 1, standaloneAuth: 1 } },
    ) as Promise<{ _id: any; email: string; standaloneAuth: StandaloneAuth } | null>;
}

/** Counts a failure and locks once the limit is reached. */
async function recordFailure(userId: any, kind: 'login' | 'recovery') {
    const failures = kind === 'login' ? 'standaloneAuth.loginFailures' : 'standaloneAuth.recoveryFailures';
    const lockedUntil = kind === 'login' ? 'standaloneAuth.loginLockedUntil' : 'standaloneAuth.recoveryLockedUntil';
    const max = kind === 'login' ? LOGIN_MAX_FAILURES : RECOVERY_MAX_FAILURES;
    const lockMs = kind === 'login' ? LOGIN_LOCK_MS : RECOVERY_LOCK_MS;

    const updated = await users().findOneAndUpdate(
        { _id: userId },
        { $inc: { [failures]: 1 } },
        { returnDocument: 'after', projection: { standaloneAuth: 1 } },
    );
    const count = kind === 'login'
        ? updated?.standaloneAuth?.loginFailures
        : updated?.standaloneAuth?.recoveryFailures;
    if (typeof count === 'number' && count >= max) {
        await users().updateOne(
            { _id: userId },
            { $set: { [failures]: 0, [lockedUntil]: new Date(Date.now() + lockMs) } },
        );
    }
}

export async function isSetupRequired(): Promise<boolean> {
    return !(await setupMarkers().findOne({ _id: SETUP_MARKER_ID }));
}

export async function setupFirstAccount(input: {
    email: string;
    password: string;
    securityQuestions: Array<{ question: string; answer: string }>;
    deviceName: string;
}) {
    const email = normalizeEmail(input.email);

    if (!(await isSetupRequired())) {
        throw new StandaloneAuthError('This server is already set up. Sign in instead.', 409);
    }

    // Hash before claiming the marker so a slow hash cannot leave setup half-done.
    const standaloneAuth: StandaloneAuth = {
        passwordHash: await hashSecret(input.password),
        securityQuestions: await Promise.all(input.securityQuestions.map(async ({ question, answer }) => ({
            question,
            answerHash: await hashSecret(normalizeAnswer(answer)),
        }))),
        passwordUpdatedAt: new Date(),
        loginFailures: 0,
        loginLockedUntil: null,
        recoveryFailures: 0,
        recoveryLockedUntil: null,
    };

    try {
        await setupMarkers().insertOne({ _id: SETUP_MARKER_ID, email, createdAt: new Date() });
    } catch (error: any) {
        if (error?.code === 11000) {
            throw new StandaloneAuthError('This server is already set up. Sign in instead.', 409);
        }
        throw error;
    }

    try {
        await xpressSecurity.userSession.createUserIfNotExists(email);
        await users().updateOne({ email }, { $set: { standaloneAuth } });
        return await createLoginResponse(email, 'web', input.deviceName);
    } catch (error) {
        // Release the marker so setup can be retried.
        await setupMarkers().deleteOne({ _id: SETUP_MARKER_ID }).catch(() => undefined);
        throw error;
    }
}

export async function loginWithPassword(input: { email: string; password: string; deviceName: string }) {
    const email = normalizeEmail(input.email);
    const user = await findCredentialUser(email);

    if (!user) {
        await verifyAgainstDummy(input.password);
        throw new StandaloneAuthError('Incorrect email or password.', 401);
    }

    const auth = user.standaloneAuth;
    if (auth.loginLockedUntil && new Date(auth.loginLockedUntil) > new Date()) {
        throw new StandaloneAuthError(lockedMessage(new Date(auth.loginLockedUntil)), 429);
    }

    if (!(await verifySecret(input.password, auth.passwordHash))) {
        await recordFailure(user._id, 'login');
        throw new StandaloneAuthError('Incorrect email or password.', 401);
    }

    await users().updateOne(
        { _id: user._id },
        { $set: { 'standaloneAuth.loginFailures': 0, 'standaloneAuth.loginLockedUntil': null } },
    );

    try {
        return await createLoginResponse(email, 'web', input.deviceName);
    } catch (error: any) {
        if (/blocked/i.test(String(error?.message))) {
            throw new StandaloneAuthError('This account cannot sign in.', 403);
        }
        throw error;
    }
}

export async function getRecoveryQuestions(emailInput: string): Promise<string[]> {
    const user = await findCredentialUser(normalizeEmail(emailInput));
    if (!user || user.standaloneAuth.securityQuestions?.length !== 2) {
        throw new StandaloneAuthError('No account with password sign-in uses this email.', 404);
    }
    return user.standaloneAuth.securityQuestions.map(({ question }) => question);
}

export async function resetPasswordWithAnswers(input: {
    email: string;
    answers: [string, string];
    newPassword: string;
    deviceName: string;
}) {
    const email = normalizeEmail(input.email);
    const user = await findCredentialUser(email);

    if (!user || user.standaloneAuth.securityQuestions?.length !== 2) {
        await verifyAgainstDummy(input.answers[0]);
        throw new StandaloneAuthError('Those answers do not match our records.', 401);
    }

    const auth = user.standaloneAuth;
    if (auth.recoveryLockedUntil && new Date(auth.recoveryLockedUntil) > new Date()) {
        throw new StandaloneAuthError(lockedMessage(new Date(auth.recoveryLockedUntil)), 429);
    }

    // Check both answers every time, so the response never reveals which one was wrong.
    const results = await Promise.all(auth.securityQuestions.map(({ answerHash }, index) =>
        verifySecret(normalizeAnswer(input.answers[index]), answerHash)));

    if (!results.every(Boolean)) {
        await recordFailure(user._id, 'recovery');
        throw new StandaloneAuthError('Those answers do not match our records.', 401);
    }

    await users().updateOne(
        { _id: user._id },
        {
            $set: {
                'standaloneAuth.passwordHash': await hashSecret(input.newPassword),
                'standaloneAuth.passwordUpdatedAt': new Date(),
                'standaloneAuth.loginFailures': 0,
                'standaloneAuth.loginLockedUntil': null,
                'standaloneAuth.recoveryFailures': 0,
                'standaloneAuth.recoveryLockedUntil': null,
            },
        },
    );

    // Whoever knew the old password is signed out everywhere.
    const sessions = await getDb().collection('user_secure_sessions')
        .find({ userId: String(user._id), isRevoked: false }, { projection: { _id: 1 } })
        .toArray();
    for (const session of sessions) {
        await xpressSecurity.userSession.invalidateRefreshToken(String(session._id), true)
            .catch((error) => console.error('Failed to revoke session after password reset:', error));
    }

    return createLoginResponse(email, 'web', input.deviceName);
}
