require('dotenv').config();

import express from 'express';
import path from 'path';
import fs from 'fs';
import amqplib from 'amqplib/callback_api';
import { xpressQueue } from '@skyslit/xpress-defense';
import { MongoClient } from 'mongodb';
import { setDb } from './core/db';
import { createAppClient } from './core/app-client';
import promClient from 'prom-client';
import http from 'http';

promClient.collectDefaultMetrics();

function loadAllQueues() {
    let enabledQueues: string[] = [];
    if (process.env['ENABLED_QUEUE_JS_FILENAMES']) {
        enabledQueues = String(process.env['ENABLED_QUEUE_JS_FILENAMES']).replace(' ', '').split(',');
    }
    const dirPath = path.join(__dirname, 'queues');
    const files = fs.readdirSync(dirPath);
    const arrayOfFiles: string[] = [];

    files.forEach((file) => {
        if (file.endsWith('.js') && (enabledQueues.length === 0 || enabledQueues.includes(file))) {
            const filePath = file;
            require(`./queues/${file}`);
            arrayOfFiles.push(filePath);
        }
    });

    return arrayOfFiles;
}

console.log('Worker Version: ' + process.env.VERSION);
console.log('Loading queues...');
loadAllQueues();

const RABBIT_MQ_ENDPOINT = process.env['RABBIT_MQ_ENDPOINT'];

const metricsApp = express();
metricsApp.get('/metrics', async (req, res) => {
    res.set('Content-Type', promClient.register.contentType);
    res.end(await promClient.register.metrics());
});
const metricsServer = http.createServer(metricsApp);
metricsServer.on('error', (err) => {
    console.error('Metrics server error', err);
});
const METRICS_PORT = Number(process.env.METRICS_PORT) || 9090;
metricsServer.listen(METRICS_PORT, () => {
    console.log(`Metrics server is running on port ${METRICS_PORT}`);
});

amqplib.connect(RABBIT_MQ_ENDPOINT, (error0, connection) => {
    if (error0) {
        throw error0;
    }

    connection.on('error', (err) => {
        console.error('RabbitMQ connection error:', err);
        // process.exit(1);
    });

    connection.createChannel(async function (error1, channel) {
        channel.on('error', (err) => {
            console.error('RabbitMQ connection error:', err);
            process.exit(1);
        });

        console.log('Channel created');

        if (error1) {
            throw error1;
        }

        const MONGO_URI = process.env['MONGO_URI'];

        setDb(await MongoClient.connect(MONGO_URI));

        createAppClient(process.env['APP_SERVER_URL'])

        const allQueues = xpressQueue.getAllQueues();
        for (const queue of allQueues) {
            await queue.listen(channel as any);
        }
    });
});