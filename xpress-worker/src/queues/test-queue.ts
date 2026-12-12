import { xpressQueue } from "@skyslit/xpress-defense";

const TestQueue = new xpressQueue.Queue('test-queue');

TestQueue.onItem = async (item) => {
    const { countUpto, intervalInMs } = JSON.parse(item.content.payload);
    return new Promise((resolve, reject) => {
        let counter = 0;
        setInterval(async () => {
            if (counter === countUpto) {
                resolve();
            } else {
                counter++;
                await item.updateProgress((counter / countUpto) * 100);
            }
        }, intervalInMs);
    })
}

export default TestQueue;