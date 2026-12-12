import { ContextData } from "../renderer";
import { PageController } from "./page";
import * as deliverySettingsRepository from '../repositories/delivery-settings-repository';
import { getStoreCountry } from '../lib/store-currency';

export class CheckoutController extends PageController {
    constructor(page: any) {
        super(page);
    }

    getTemplateFilename() {
        return 'checkout.html'
    }

    async processContext(context: ContextData) {
        context.shouldHideBadge = true;

        // Use enriched store settings (prefetched above) for payment methods
        const storeSettings = context.storeSettings;

        // Delivery options for "Choose delivery method" (site delivery-settings)
        const deliverySettingsDoc = await deliverySettingsRepository.findBySiteId(String(context.siteId));
        const allDeliveryOptions = deliverySettingsDoc?.deliveryOptions ?? [];
        const filtered = allDeliveryOptions.filter((o: any) => o.enabled !== false);
        const deliveryOptions = filtered.map((o: any, i: number) => ({ ...o, id: o.id || `opt_${i}` }));
        const defaultOption = deliveryOptions.find((o: any) => o.isDefault === true) ?? deliveryOptions[0];
        (context.page as any).deliveryOptions = deliveryOptions;
        (context.page as any).defaultDeliveryOptionId = defaultOption?.id ?? null;
        (context.page as any).disableInternationalDelivery =
            deliverySettingsDoc?.internationalOption?.disableInternationalDelivery === true;
        const storeCountry = getStoreCountry(storeSettings?.countryData);
        (context.page as any).storeCountryCode = storeCountry.countryCode;
        (context.page as any).storeDialCode = storeCountry.dialCode;

        if (storeSettings && storeSettings.paymentMethods) {
            // Filter only enabled and connected payment methods
            const enabledPaymentMethods = storeSettings.paymentMethods.filter(
                (method: any) => method.isEnabled && method.isConnected
            );

            // Customize payment method display
            const customizedMethods = enabledPaymentMethods.map((method: any) => {
                if (method.id === 'razorpay') {
                    return {
                        ...method,
                        name: method.name || 'Pay Online',
                        icon: method.icon || '💳',
                        displayName: method.name || 'Pay Online'
                    };
                } else if (method.id === 'upi') {
                    return {
                        ...method,
                        name: method.name || 'Pay directly via UPI',
                        icon: method.icon || '📱',
                        displayName: method.name || 'Pay directly via UPI',
                        upiId: method.upiId || null // Include UPI ID if available
                    };
                } else if (method.id === 'cod') {
                    return {
                        ...method,
                        name: method.name || 'Cash on Delivery',
                        icon: method.icon || '💰',
                        displayName: method.name || 'Cash on Delivery'
                    };
                }
                return {
                    ...method,
                    name: method.name || method.id,
                    icon: method.icon || '💳',
                    displayName: method.name || method.id
                };
            });

            // Sort to put COD last
            const sortedMethods = customizedMethods.sort((a: any, b: any) => {
                if (a.id === 'cod') return 1;
                if (b.id === 'cod') return -1;
                return 0;
            });

            context.page.paymentMethods = sortedMethods;
        } else {
            // Default empty array if no payment methods configured
            context.page.paymentMethods = [];
        }
        const checkoutFullTitle = `Checkout | ${context.site?.title}`;
        if (context.seo) {
            context.seo.title = checkoutFullTitle;
            context.seo.description = 'Secure checkout — review your order, choose payment options, and complete your purchase safely.';
        }
        
        (context.page as any).metaTitle = checkoutFullTitle;

        context.hideFooter = true;

        return context;
    }
}