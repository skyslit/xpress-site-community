import { Cart } from "..";
import { roundNumber } from "../utils/round-amount";

export async function calculateHandlingFee(cart: Cart): Promise<Cart> {
    const notes: Array<{ name: string; amount: number; note: string }> = [];
    let handlingFee = 0;

    for (const item of cart.data.items) {
        const fee = item.normalizedProduct?.handlingFee;
        if (!fee?.enabled) {
            continue;
        }

        const unitAmount = Number(fee.amount);
        const lineAmount =
            fee.type === 'per_qty' ? unitAmount * item.quantity : unitAmount;
        const roundedLine = roundNumber(lineAmount);
        handlingFee += roundedLine;

        notes.push({
            name: item.name || item.normalizedProduct?.name,
            amount: roundedLine,
            note: (fee.note || '').trim(),
        });
    }

    cart.data.handlingFee = roundNumber(handlingFee);
    cart.data.handlingFeeNotes = notes;
    return cart;
}
