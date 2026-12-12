/**
 * Password sign-in for STANDALONE_MODE installs (see services/standalone-auth).
 * Every route 404s unless STANDALONE_MODE=true, which is also how xpress-web
 * decides between this flow and emailed one-time codes.
 *
 *   GET  /api/auth/v1/standalone/status
 *   POST /api/auth/v1/standalone/setup
 *   POST /api/auth/v1/standalone/login
 *   POST /api/auth/v1/standalone/recovery/questions
 *   POST /api/auth/v1/standalone/recovery/reset
 */
import express from 'express';
import { z } from 'zod';
import { isStandaloneMode } from '../../lib/standalone-mode';
import {
    ANSWER_MIN_LENGTH,
    getRecoveryQuestions,
    isSetupRequired,
    loginWithPassword,
    PASSWORD_MAX_LENGTH,
    PASSWORD_MIN_LENGTH,
    resetPasswordWithAnswers,
    SECURITY_QUESTIONS,
    setupFirstAccount,
    StandaloneAuthError,
} from '../../services/standalone-auth';

const router = express.Router();

const PREFIX = '/standalone';

router.use(PREFIX, (_req, res, next) => {
    if (!isStandaloneMode()) {
        return res.status(404).json({ error: 'Not found' });
    }
    next();
});

/**
 * Per-client cap on credential attempts (in memory; the standalone image runs
 * one API process). Unknown emails never reach the per-account lockout, so this
 * is what bounds password guessing across accounts and the scrypt work it costs.
 * Behind the image's nginx the client address arrives in X-Real-IP.
 */
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS_PER_WINDOW = 30;
const attempts = new Map<string, { count: number; windowStart: number }>();

const limitAttempts: express.RequestHandler = (req, res, next) => {
    const client = String(req.headers['x-real-ip'] || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const entry = attempts.get(client);
    if (!entry || now - entry.windowStart > ATTEMPT_WINDOW_MS) {
        attempts.set(client, { count: 1, windowStart: now });
    } else if (++entry.count > MAX_ATTEMPTS_PER_WINDOW) {
        return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
    }
    if (attempts.size > 10_000) {
        for (const [key, value] of attempts) {
            if (now - value.windowStart > ATTEMPT_WINDOW_MS) attempts.delete(key);
        }
    }
    next();
};

const emailSchema = z.string().trim().email('Please enter a valid email address').max(254);
const passwordSchema = z.string()
    .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
    .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters`);
const answerSchema = z.string().trim()
    .min(ANSWER_MIN_LENGTH, 'Please answer both security questions')
    .max(200, 'Answers must be at most 200 characters');
const deviceNameSchema = z.string().trim().min(1).max(120).optional();

const setupSchema = z.object({
    email: emailSchema,
    password: passwordSchema,
    securityQuestions: z.array(z.object({
        question: z.enum(SECURITY_QUESTIONS),
        answer: answerSchema,
    })).length(2, 'Choose two security questions'),
    deviceName: deviceNameSchema,
}).refine(
    (body) => body.securityQuestions[0].question !== body.securityQuestions[1].question,
    { message: 'Choose two different security questions' },
);

const loginSchema = z.object({
    email: emailSchema,
    password: z.string().min(1, 'Enter your password').max(PASSWORD_MAX_LENGTH),
    deviceName: deviceNameSchema,
});

const questionsSchema = z.object({ email: emailSchema });

const resetSchema = z.object({
    email: emailSchema,
    answers: z.tuple([answerSchema, answerSchema]),
    newPassword: passwordSchema,
    deviceName: deviceNameSchema,
});

function handle<T extends z.ZodTypeAny>(
    schema: T,
    action: (body: z.infer<T>) => Promise<unknown>,
): express.RequestHandler {
    return async (req, res) => {
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid request' });
        }
        try {
            return res.json(await action(parsed.data));
        } catch (error) {
            if (error instanceof StandaloneAuthError) {
                return res.status(error.status).json({ error: error.message });
            }
            console.error('Standalone auth error:', error);
            return res.status(500).json({ error: 'Internal server error' });
        }
    };
}

router.get(`${PREFIX}/status`, async (_req, res) => {
    try {
        return res.json({
            enabled: true,
            setupRequired: await isSetupRequired(),
            securityQuestions: SECURITY_QUESTIONS,
            passwordMinLength: PASSWORD_MIN_LENGTH,
        });
    } catch (error) {
        console.error('Standalone auth status error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.post(`${PREFIX}/setup`, limitAttempts, handle(setupSchema, (body) => setupFirstAccount({
    email: body.email,
    password: body.password,
    securityQuestions: body.securityQuestions,
    deviceName: body.deviceName || 'Not available',
})));

router.post(`${PREFIX}/login`, limitAttempts, handle(loginSchema, (body) => loginWithPassword({
    email: body.email,
    password: body.password,
    deviceName: body.deviceName || 'Not available',
})));

router.post(`${PREFIX}/recovery/questions`, limitAttempts, handle(questionsSchema, async (body) => ({
    questions: await getRecoveryQuestions(body.email),
})));

router.post(`${PREFIX}/recovery/reset`, limitAttempts, handle(resetSchema, (body) => resetPasswordWithAnswers({
    email: body.email,
    answers: [String(body.answers[0]), String(body.answers[1])],
    newPassword: body.newPassword,
    deviceName: body.deviceName || 'Not available',
})));

export default router;
