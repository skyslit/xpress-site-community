import { ObjectId } from "mongodb";
import { xpressQueue } from "@skyslit/xpress-defense";
import { getDb } from "../core/db";

const OrderProcessing = new xpressQueue.Queue('order-processing');
const rendererBaseUrl = process.env.RENDERER_BASE_URL || 'http://xpress-renderer';

async function processOrder(orderId: string) {
    try {
        console.log('Processing order', orderId, 'from renderer', rendererBaseUrl);
        const db = getDb();
        const ordersCollection = db.collection('orders');
        const order = await ordersCollection.findOne({ _id: new ObjectId(orderId), processed: { $ne: true } }, {
            projection: {
                paymentMethodPayload: 1,
                processed: 1,
                siteId: 1,
            }
        });

        if (!order?.paymentMethodPayload?.orderId) {
            throw new Error('Order not found');
        }

        const reference = encodeURIComponent(String(order.paymentMethodPayload.orderId));
        const response = await fetch(`${rendererBaseUrl}/__internal/payment/process?orderId=${reference}&source=poll`);
        if (!response.ok) {
            throw new Error(`Payment process failed (${response.status})`);
        }
    } catch (e) {
        console.error('Error processing order', e);
        throw e;
    }
}

OrderProcessing.onItem = async (item) => {
    const { pendingOrders } = JSON.parse(item.content.payload);
    try {
        await Promise.allSettled(pendingOrders.map((d: any) => processOrder(d._id)));
    } catch (e) {
        console.error('Error processing order', e);
        throw e;
    }
}

export default OrderProcessing;