import { ContextData } from "../renderer";
import Handlebars from 'handlebars';
import { markdownToHtmlLite } from "../renderer-utils/render-markdown";
import { PageController } from "./page";

function replacePolicyPlaceholders(content: string, site: any, storeSettings: any, deliveryFee?: number): string {
    const mainBranch = site?.site?.branches?.find((b: any) => b?.slug === 'main') || site?.site?.branches?.[0];

    const store = {
        name: site?.companyName,
        contactEmail: mainBranch?.meta?.contact?.email,
        contactPhone: mainBranch?.meta?.contact?.phone,
        returnDays: storeSettings?.tradePolicies?.returnDays,
        shippingCost: typeof deliveryFee === 'number' ? deliveryFee : undefined
    };

    return Handlebars.compile(content)({ store });
}

export class PolicyController extends PageController {
    constructor(page: any) {
        super(page);
    }

    getTemplateFilename() {
        return 'policy.html'
    }

    async processContext(context: ContextData, args: any) {
        const documentType = (args?.documentType as string | undefined) || '';
        const titleMap: Record<string, string> = {
            terms: 'Terms',
            refund: 'Return & Refund Policy',
            shipping: 'Shipping Policy',
            privacy: 'Privacy Policy'
        };

        const policyDocuments = (context.storeSettings as any)?.policyDocuments || {};
        const doc = policyDocuments?.[documentType];

        const isEnabled = doc?.isEnabled !== false;
        let content = typeof doc?.content === 'string' ? doc.content : '';

        // Replace placeholders with actual store data (deliveryFee from delivery-settings base fare withinDistrict, else store-settings)
        if (content) {
            const options = context.storeSettings?.deliverySettings?.deliveryOptions?.filter((o: any) => o.enabled !== false) ?? [];
            const defaultOption = options.find((o: any) => o.isDefault === true) ?? options[0];
            const rates = defaultOption?.conditionalRates ?? [];
            const baseFare = rates.find((r: any) => r.isBaseFare === true) ?? rates[0];
            const deliveryFee =
                typeof (baseFare as any)?.withinDistrict === 'number'
                    ? (baseFare as any).withinDistrict
                    : 0;
            content = replacePolicyPlaceholders(content, context.site, context.storeSettings, deliveryFee);
        }

        context.page.policyTitle = titleMap[documentType] || 'Policy';
        context.page.policyContent = isEnabled ? content : '';
        context.page.policyContentHtml = isEnabled ? markdownToHtmlLite(content) : '';

        const policyFullTitle = `${context.page.policyTitle || 'Policy'} | ${context.site?.title}`;
        if (context.seo) {
            context.seo.title = policyFullTitle;
            context.seo.description = 'View our policy details and understand our policies.';
        }
        (context.page as any).metaTitle = policyFullTitle;
        return context;
    }
}