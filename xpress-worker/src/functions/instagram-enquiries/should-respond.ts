import { Enquiry } from "./extract-enquiries";

const DEFAULT_TRIGGER_KEYWORDS = ["link", "price"];

export function shouldRespond(enquiry: Enquiry, tracker: any): boolean {
    const { text } = enquiry;
    const customKeywords = Array.isArray(tracker?.customTriggerKeywords)
        ? tracker.customTriggerKeywords
        : [];
    const triggerKeywords = [...DEFAULT_TRIGGER_KEYWORDS, ...customKeywords];

    if (triggerKeywords.some((keyword) => text.toLowerCase().includes(keyword))) {
        return true;
    } else {
        throw new Error(`No trigger keywords found in enquiry text: ${text}`);
    }
}