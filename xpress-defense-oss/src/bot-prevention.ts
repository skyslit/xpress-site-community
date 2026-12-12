export async function verifyTurnstileResponse(response: string): Promise<{ success: boolean, [key: string]: any }> {
    if (!process.env.TURNSTILE_SECRET_KEY) {
        throw new Error('TURNSTILE_SECRET_KEY is not set');
    }

    try {
        const res = await fetch(`https://challenges.cloudflare.com/turnstile/v0/siteverify`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ secret: process.env.TURNSTILE_SECRET_KEY, response }),
        });

        const data = await res.json();
        return {
            ...data,
            success: data.success,
        };
    } catch (error) {
        console.error(error);
        return {
            success: false,
            message: 'Failed to verify turnstile response',
            error: error instanceof Error ? error.message : 'Unknown error',
        };
    }
}