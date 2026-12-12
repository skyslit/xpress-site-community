import amqplib from 'amqplib';
import { getDb } from './db';
import { ObjectId } from 'mongodb';
import path from 'path';
import fse from 'fs-extra'
import moment from 'moment';

export class QueueItem {
    queue: Queue
    channel: amqplib.Channel;
    rawMsg: any;
    content: {
        _id?: any,
        attempt?: number,
        maxRetry?: number
        queueName: string,
        workspaceId: string
        payload: any
        meta?: any
        progress?: number,
        progressLabel?: string
        err?: any
        createdAt: Date
    }
    
    constructor(content: any, channel: amqplib.Channel, rawMsg: any, q: Queue) {
        this.content = content;
        this.channel = channel;
        this.rawMsg = rawMsg;
        this.queue = q;
    }

    acknowledged: boolean = false;
    async acknowledge() {
        if (this.acknowledged === true) {
            return;
        }

        this.channel.ack(this.rawMsg);
        this.acknowledged = true;
        console.log("Acknowledged");

        await this.recordActivity(`Queue item acknowledged`, 'success');
    }

    private _progressDataBuffer: any[] = [];
    private _flushTimer: NodeJS.Timeout | null = null;
    private _flushInterval: number = 2000; // 2 seconds

    private async flushProgressData() {
        if (this._progressDataBuffer.length === 0) {
            return;
        }

        try {
            // Get the latest progress data (most recent)
            const latestData = this._progressDataBuffer[this._progressDataBuffer.length - 1];
            
            // Clear the buffer after successful flush
            this._progressDataBuffer = [];

            await fetch(`${process.env.SOCKET_SERVER_ENDPOINT}/api/v1/events/emit`, {
                method: 'POST',
                body: JSON.stringify({
                    room: `job-update/${this.content._id}`,
                    event: `job-update/${this.content._id}`,
                    data: latestData
                }),
                headers: {
                    'Content-Type': 'application/json'
                }
            });
        } catch (e) {
            console.error('Error flushing progress data:', e);
        }
    }

    private scheduleFlush() {
        // Clear existing timer if any
        if (this._flushTimer) {
            clearTimeout(this._flushTimer);
        }

        // Schedule new flush
        this._flushTimer = setTimeout(() => {
            this.flushProgressData();
            this._flushTimer = null;
        }, this._flushInterval);
    }

    async emitProgressToSocket(data: any) {
        try {
            // Add data to buffer
            this._progressDataBuffer.push(data);

            // Schedule auto-flush if not already scheduled
            if (!this._flushTimer) {
                this.scheduleFlush();
            }
        } catch (e) {
            console.error('Error in emitProgressToSocket:', e);
        }
    }
    
    async updateProgress(rate: number, label?: string) {
        rate = Number(Math.min(rate, 100).toFixed(2));
        
        const setter: any = {
            progress: rate
        };

        if (typeof label === 'string') {
            setter.progressLabel = label;
        }

        const db = await getDb();
        await db.collection('jobs').updateOne({
            _id: ObjectId.createFromHexString(String(this.content._id))
        }, {
            $set: setter
        });

        await this.recordActivity(`Progress changed to ${rate}%${label ? ` (${label})` : ''}`);

        await this.emitProgressToSocket({ progress: rate, progressLabel: label });

        return true;
    }

    async markItemAsCompleted() {
        const db = await getDb();
        await db.collection('jobs').updateOne({
            _id: ObjectId.createFromHexString(String(this.content._id))
        }, {
            $set: {
                completedAt: (new Date()),
                finalStatus: 'completed'
            }
        });

        await this.emitProgressToSocket({ progress: 100, progressLabel: 'Completed' });
    }

    async markItemAsFailed() {
        const db = await getDb();
        await db.collection('jobs').updateOne({
            _id: ObjectId.createFromHexString(String(this.content._id))
        }, {
            $set: {
                completedAt: (new Date()),
                finalStatus: 'failed'
            }
        });

        await this.emitProgressToSocket({ progress: 0, progressLabel: 'Failed' });
    }

    canRetry() {
        let maxRetry = this.content.maxRetry;
        if (isNaN(maxRetry)) {
            maxRetry = 0;
        }

        return this.content.attempt < maxRetry;
    }

    async recordAttempt() {
        const db = await getDb();
        let currentAttempt = this.content.attempt;
        if (isNaN(currentAttempt)) {
            currentAttempt = 0;
        }

        currentAttempt = currentAttempt + 1;

        await db.collection('jobs').updateOne({
            _id: ObjectId.createFromHexString(String(this.content._id))
        }, {
            $set: {
                attempt: currentAttempt
            }
        });

        this.content.attempt = currentAttempt;
    }

    async recordActivity(message: string, type: 'success' | 'error' | 'warn' | 'info' = 'info') {
        const db = await getDb();
        await db.collection('jobs').updateOne({
            _id: ObjectId.createFromHexString(String(this.content._id))
        }, {
            $push: {
                log: {
                    message,
                    type,
                    timeInUtc: (moment.utc().toDate()),
                    onAttempt: this.content.attempt
                }
            } as any
        });

        return true;
    }

    hasCleanedTempDir = false;
    getTempDir() {
        const dir = path.join(__dirname, '../../temp-working-dir', this.queue.name);

        if (this.hasCleanedTempDir === false) {
            fse.emptyDirSync(dir);
            this.hasCleanedTempDir = true;
        }
        
        return dir;
    }

    // Cleanup method to flush any remaining progress data
    async cleanup() {
        if (this._flushTimer) {
            clearTimeout(this._flushTimer);
            this._flushTimer = null;
        }
        
        // Flush any remaining data in buffer
        if (this._progressDataBuffer.length > 0) {
            await this.flushProgressData();
        }
    }
}

const queueMap: any = {};

export function getQueueByName(name: string): Queue | null {
    return queueMap[name] || null
}

export function getAllQueues(): Queue[] {
    return Object.keys(queueMap).map((k) => queueMap[k]);
}

export class Queue {
    name: string;

    constructor(name: string) {
        this.name = name;
        queueMap[name] = this;
        console.log(`Registered queue: ${name}`);
        
        this.listen = this.listen.bind(this);
    }

    async onItem(item: QueueItem) {
        // Do nothing
    }

    getQueueParams() {
        return {
            durable: true
        };
    }

    async listen(channel: amqplib.Channel) {
        await channel.assertQueue(this.name, this.getQueueParams() as any);

        channel.prefetch(1);

        console.log(`Queue '${this.name}' asserted`);

        console.log(" [*] Waiting for messages in %s. To exit press CTRL+C", this.name);

        await channel.consume(this.name, async (msg) => {
            console.log(" [x] Received %s", msg.content);
            
            try {
                const content = JSON.parse(String(msg.content));
                const jobId = ObjectId.createFromHexString(content._id);
                const job: any = await (await getDb()).collection('jobs').findOne({ _id: jobId });
                if (job === null) {
                    console.log('Job not found');
                    channel.ack(msg);
                    return;
                }

                job._id = String(job._id);

                const item = new QueueItem(job, channel, msg, this);

                let canRetry = item.canRetry();
                if (canRetry === false) {
                    await item.recordActivity(`Max attempt reached, removing from the queue`, 'error');
                    await item.markItemAsFailed();
                    channel.ack(msg);
                    console.log('Item failed to process');
                    return;
                }

                try {
                    await item.recordAttempt();
                    await item.recordActivity('Process starting');

                    await this.onItem(item);

                    await item.markItemAsCompleted();

                    await item.updateProgress(100);

                    await item.acknowledge();
                    await item.recordActivity('Process finished', 'success');
                    await item.markItemAsCompleted();
                } catch (e) {
                    console.error(e);
                    console.log('Item failed to process');
                    
                    await item.recordActivity(`Process failed: ${e?.message}`, 'error');
                    
                    canRetry = item.canRetry();
                    if (canRetry === true) {
                        await item.recordActivity(`Retrying...`);
                        channel.nack(msg);
                    } else {
                        await item.recordActivity(`Max attempt reached, removing from the queue`);
                        channel.ack(msg);
                    }

                    await item.markItemAsFailed();
                }
            } catch (e) {
                console.error(e);

                await (await getDb()).collection('errored_jobs').insertOne({
                    payload: String(msg.content),
                    error: e,
                    createdAt: (new Date())
                });

                channel.ack(msg);
            }
        }, {
            noAck: false
        });
    }
}


let channel: amqplib.Channel;
let connection: amqplib.Connection;

async function establishConnection(force: boolean = false) {
    const RABBIT_MQ_ENDPOINT = process.env['RABBIT_MQ_ENDPOINT'];

    if (force === true) {
        if (channel) {
            await channel.close();
            channel = null;
        }

        if (connection) {
            await connection.close()
            connection = null;
        }
    }

    if (!connection) {
        connection = await amqplib.connect(RABBIT_MQ_ENDPOINT);
        console.log('Connected to queue');
    } else {
        console.log('Using existing queue connection');
    }

    if (!channel) {
        channel = await connection.createChannel();
        console.log('Connected to channel');    
    } else {
        console.log('Using existing channel');
    }
}

export async function createJob(siteId: string, queueName: string, payload: string, maxRetry?: number) {
    const jobs = (await getDb()).collection('jobs');

    const op = await jobs.insertOne({
        siteId,
        queueName,
        payload,
        maxRetry,
        progress: 0,
        progressLabel: '',
        err: null,
        createdAt: (new Date()),
        finalStatus: 'pending',
        attempt: 0
    });

    return await jobs.findOne({ _id: op.insertedId });
}

export async function pushToQueue(queueName: string, payload: any, attempt: number = 1, force: boolean = false, extraQueueParams: any = {}) {
    try {
        await establishConnection(force);
    } catch (e) {
        console.error(e);
        console.error('Job could not be processed. Could not establish connection to queue manager.');
        process.exit(1);
    }

    try {
        await channel.assertQueue(queueName, {
            durable: true,
            ...extraQueueParams
        });

        const success = channel.sendToQueue(queueName, Buffer.from(JSON.stringify(payload)), {
            persistent: true
        });

        if (success === false) {
            throw new Error('Send to queue not success');
        }

        return true;
    } catch (e) {
        if (attempt < 2) {
            await pushToQueue(queueName, payload, attempt + 1, true);
        }
    }

    return false;
}

export async function closeRabbitMQConnection() {
    if (channel) {
        await channel.close();
        channel = null;
    }

    if (connection) {
        await connection.close();
        connection = null;
    }
}