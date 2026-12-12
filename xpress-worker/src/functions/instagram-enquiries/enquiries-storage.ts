import { getDb } from "../../core/db";
import { Enquiry, EnquiryProcessStatus } from "./extract-enquiries";

export async function saveEnquiries(enquiries: Array<Enquiry>) {
    if (enquiries.length < 1) {
        return;
    }

    const db = getDb();
    const collection = db.collection('instagram-enquiries-v2');
    const result = await collection.insertMany(enquiries);
    return result;
}

export async function updateEnquiryProcessStatus(enquiries: Array<Enquiry>, status: EnquiryProcessStatus, errorMessage?: string) {
    const db = getDb();
    const collection = db.collection('instagram-enquiries-v2');
    const result = await collection.updateMany({ _id: { $in: enquiries.map(enquiry => enquiry._id) } }, { $set: { processStatus: status, errorMessage: errorMessage } });
    return result;
}