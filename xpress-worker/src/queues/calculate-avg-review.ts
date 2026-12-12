import { ObjectId } from "mongodb";
import { xpressQueue } from "@skyslit/xpress-defense";
import { getDb } from "../core/db";

const CalculateAvgReviewQueue = new xpressQueue.Queue('calculate-avg-review');

export async function calculateAvgReview(docId: string) {
    const db = getDb();
    const productAvgReview: any = await db.collection('product_avg_reviews').findOne({ _id: ObjectId.createFromHexString(docId) });
    if (productAvgReview?.needRecalculation === true) {

        const allReviews = await db.collection('product_reviews').find({
            siteId: productAvgReview.siteId,
            productId: productAvgReview.productId,
            status: 'public'
        }).toArray();

        const totalReviews = allReviews.length;
        const totalRating = allReviews.reduce((acc, review) => {
            acc.total = acc.total + review.rating;
            switch (review.rating) {
                case 1:
                    acc.one++;
                    break;
                case 2:
                    acc.two++;
                    break;
                case 3:
                    acc.three++;
                    break;
                case 4:
                    acc.four++;
                    break;
                case 5:
                    acc.five++;
                    break;
                default:
                    break;
            }
            return acc;
        }, {
            totalReviews,
            total: 0,
            one: 0,
            two: 0,
            three: 0,
            four: 0,
            five: 0
        });

        // 0 public reviews → 0/0 is NaN, which JSON serializes as null and breaks clients.
        const avgRating =
            totalReviews > 0 ? Number((totalRating.total / totalReviews).toFixed(1)) : 0

        const payloadToSet = { 
            avgRating, 
            ...totalRating, 
            updatedAt: new Date(),
            needRecalculation: false
        }

        await db.collection('product_avg_reviews').updateOne({ 
            _id: ObjectId.createFromHexString(docId) 
        }, { 
            $set: payloadToSet
        });

        await db.collection('products').updateOne({
            _id: ObjectId.createFromHexString(productAvgReview.productId),
            siteId: productAvgReview.siteId
        }, {
            $set: {
                customerRatings: payloadToSet,
                rating: payloadToSet.avgRating,
                reviews: payloadToSet.totalReviews,
            }
        });
    }
}

CalculateAvgReviewQueue.getQueueParams = () => {
    return {
        durable: true,
        expires: 60000,
        maxLength: 1,
        arguments: {
            'x-overflow': 'drop-head'
        }
    }
}

CalculateAvgReviewQueue.onItem = async () => {
    const db = getDb();

    const pendingCalculations = await db.collection('product_avg_reviews').find({
        needRecalculation: true
    }).toArray();

    console.log(`Found ${pendingCalculations.length} pending products for review reconciliation`);

    const BATCH_SIZE = 5;
    for (let i = 0; i < pendingCalculations.length; i += BATCH_SIZE) {
        const batch = pendingCalculations.slice(i, i + BATCH_SIZE);
        await Promise.allSettled(
            batch.map((calculation) => calculateAvgReview(calculation._id.toString()))
        );
    }
}

export default CalculateAvgReviewQueue;