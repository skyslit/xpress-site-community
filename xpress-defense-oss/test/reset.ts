import { getDb } from '../src/db';
import { getRedisClient } from '../src/redis';
import { expoCalls, installExpoStub } from './expo-stub';
import { fetchCalls, resetFetchHandler } from './fetch-stub';
import { sesMock } from './ses-mock';

export async function resetState() {
    const db = await getDb();
    await db.dropDatabase();

    const redis = await getRedisClient();
    await redis.flushDb();

    sesMock.resetHistory();
    expoCalls.length = 0;
    installExpoStub();
    fetchCalls.length = 0;
    resetFetchHandler();
}

export function useStateReset() {
    beforeEach(async function () {
        await resetState();
    });
}
