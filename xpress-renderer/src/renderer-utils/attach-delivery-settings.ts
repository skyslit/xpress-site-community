import { ContextData } from "../renderer";
import * as deliverySettingsRepository from '../repositories/delivery-settings-repository';

export async function attachDeliverySettings(context: ContextData) {
    // Override free-shipping footer copy from new delivery-settings when present (default option)
    const deliverySettingsDoc = await deliverySettingsRepository.findBySiteId(String(context.siteId));
    if (deliverySettingsDoc?.deliveryOptions?.length) {
        const options = deliverySettingsDoc.deliveryOptions.filter((o: any) => o.enabled !== false);
        const defaultOption = options.find((o: any) => o.isDefault === true) ?? options[0];
        if (defaultOption?.offerFreeDelivery === true) {
            (context.page.storeSettings as any).freeShippingEnabled = true;
            (context.page.storeSettings as any).freeShippingMinOrderValue =
                typeof defaultOption.minOrderValue === 'number' ? defaultOption.minOrderValue : 0;
        } else {
            (context.page.storeSettings as any).freeShippingEnabled = false;
            (context.page.storeSettings as any).freeShippingMinOrderValue = null;
        }
    }
}