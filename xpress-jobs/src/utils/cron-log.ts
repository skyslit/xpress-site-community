import { MongoClient, ObjectId } from "mongodb";

const COLLECTION = "cron_job_logs";
const DEFAULT_RETENTION_DAYS = 3;
const RESULT_LIMIT = 2000;

export type JobSummary = {
    result: string;
    failed: number;
};

let client: MongoClient | null = null;

function mongoUri() {
    const uri = process.env.MONGO_URI;
    if (!uri) throw new Error("Please define the MONGO_URI environment variable");
    return uri;
}

async function getLogClient() {
    if (!client) {
        client = new MongoClient(mongoUri());
        await client.connect();
    }
    return client;
}

function clip(value: string) {
    if (value.length <= RESULT_LIMIT) return value;
    return value.slice(0, RESULT_LIMIT);
}

function retentionDays(value: number | undefined) {
    if (value == null || !Number.isFinite(value) || value <= 0) return DEFAULT_RETENTION_DAYS;
    return value;
}

function failureCount(value: number) {
    if (!Number.isFinite(value) || value <= 0) return 0;
    return Math.floor(value);
}

function errorText(error: unknown) {
    return error instanceof Error ? error.message : String(error);
}

export async function runJob(
    job: string,
    fn: () => Promise<JobSummary>,
    options?: { retentionDays?: number },
) {
    const days = retentionDays(options?.retentionDays);
    const startedAt = new Date();
    const expireAt = new Date(startedAt.getTime() + days * 24 * 60 * 60 * 1000);
    let logId: ObjectId | null = null;
    let finished = false;

    const finish = async (graceful: boolean, failed: number, result: string) => {
        if (finished || !logId) return;
        finished = true;
        try {
            const logClient = await getLogClient();
            await logClient.db().collection(COLLECTION).updateOne(
                { _id: logId },
                {
                    $set: {
                        endedAt: new Date(),
                        graceful,
                        failed,
                        result: clip(result),
                    },
                },
            );
        } catch (error) {
            console.error("Failed to write cron job end log", error);
        }
    };

    const onSignal = (signal: NodeJS.Signals) => {
        void finish(false, 1, signal).finally(() => {
            void client?.close().catch(() => undefined).finally(() => {
                process.exit(1);
            });
        });
    };
    process.once("SIGTERM", onSignal);
    process.once("SIGINT", onSignal);

    try {
        const logClient = await getLogClient();
        const inserted = await logClient.db().collection(COLLECTION).insertOne({
            job,
            script: `dist/functions/${job}.js`,
            startedAt,
            endedAt: null,
            graceful: null,
            failed: null,
            result: null,
            retentionDays: days,
            expireAt,
        });
        logId = inserted.insertedId;
    } catch (error) {
        console.error("Failed to write cron job start log", error);
    }

    let graceful = false;
    let failed = 1;
    let result = "Job failed";
    try {
        const summary = await fn();
        failed = failureCount(summary.failed);
        result = summary.result.trim() || "ok";
        graceful = failed === 0;
    } catch (error) {
        graceful = false;
        failed = 1;
        result = errorText(error);
        console.error(error);
    }

    await finish(graceful, failed, result);
    try {
        await client?.close();
    } catch (error) {
        console.error("Failed to close cron job log client", error);
    }
    process.exit(graceful ? 0 : 1);
}
