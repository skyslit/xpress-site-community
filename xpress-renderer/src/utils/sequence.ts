import { getDb } from "../db";

// Output 24-25
function getFinancialYear(date: Date): string {
    // Convert date to IST timezone
    const dateInIST = new Date(date.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    const year = dateInIST.getFullYear();
    const month = dateInIST.getMonth(); // 0=Jan, 3=Apr
    // Financial year starts from April (month 3)
    if (month >= 3) {
        // From April to December, and next Jan/Feb/March after April
        return `${year.toString().slice(2)}-${(year + 1).toString().slice(2)}`;
    }
    // If before April, it's still part of the previous financial year
    return `${(year - 1).toString().slice(2)}-${year.toString().slice(2)}`;
}

export async function getNextOrderNumber(siteId: string, orderDate: Date) {
    const db = getDb();
    const sequencesCollection = db.collection('order_number_sequences');
    const financialYear = getFinancialYear(orderDate);
    
    const result = await sequencesCollection.findOneAndUpdate({
        siteId,
        financialYear
    }, {
        $inc: {
            current: 1
        },
        $setOnInsert: {

        }
    }, { upsert: true, returnDocument: 'after' });

    const orderNumber = `ORD/${financialYear}/${String(result.current).padStart(4, '0')}`;

    return {
        orderNumber
    };
}