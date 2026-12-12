export async function pauseForInvalidation() {
    await new Promise((resolve) => setTimeout(resolve, 1100));
}

export async function waitFor(predicate: () => Promise<boolean>, timeoutMs = 8000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
        if (await predicate()) {
            return;
        }
        await new Promise((resolve) => setTimeout(resolve, 40));
    }
    throw new Error('timed out waiting for condition');
}
