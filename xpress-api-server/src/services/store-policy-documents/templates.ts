import type { PolicyDocumentType } from './schemas'

export const POLICY_TEMPLATES: Record<PolicyDocumentType, string> = {
  privacy: `# Privacy Policy

## Information We Collect

We collect information you provide directly to us when you:
- Create an account or make a purchase
- Contact us for support
- Subscribe to our newsletter

**Personal Information:**
- Name and contact details
- Email address
- Phone number
- Billing and shipping addresses

## How We Use Your Information

We use your information to:
- Process and fulfill your orders
- Provide customer support
- Send important account updates
- Improve our services

## Data Protection

We implement industry-standard security measures to protect your personal information against unauthorized access, alteration, or disclosure.

## Contact Us

Questions about this Privacy Policy? Contact us:
- Email: {{store.contactEmail}}
- Phone: {{store.contactPhone}}`,

  terms: `# Terms & Conditions

## Acceptance of Terms

By using {{store.name}}, you agree to be bound by these terms and conditions.

## Use License

You may use {{store.name}} for personal, non-commercial purposes only.

## Disclaimer

{{store.name}} is provided "as is" without warranties of any kind.

## Limitations

{{store.name}} and its suppliers shall not be liable for any damages arising from the use of this service.

## Modifications

We may revise these terms at any time without notice.`,

  refund: `# Refund & Cancellation Policy

## Refund Policy

We offer refunds for products returned within **{{store.returnDays}} days** of purchase (Unless stated otherwise), provided they meet our return conditions.

## Eligibility Requirements

Items must be:
- Unused and in original condition
- In original packaging
- Accompanied by receipt

## Refund Process

1. Contact customer service
2. Provide your order number
3. Explain return reason
4. Follow return instructions

## Processing Time

Refunds processed within **5-7 business days** after receiving returned items.

## Cancellation Policy

**Order Cancellation:** Within 24 hours of placement
**Contact:** {{store.contactEmail}}

## Non-Refundable Items

- Digital products
- Personalized items
- Items damaged by misuse

## Contact Information

For refund requests:
- Email: {{store.contactEmail}}
- Phone: {{store.contactPhone}}`,

  shipping: `# Shipping & Delivery Policy

## Processing Time

Orders processed within **1-2 business days**.

## Shipping Methods

**Standard Shipping**
- Delivery: 5-7 business days
- Cost: {{store.shippingCost}}
- Tracking: Available

## Delivery Areas

- All major cities
- International shipping available
- Remote areas may have extended delivery times

## Order Tracking

Once shipped, you'll receive:
- Tracking number via email
- Email notification with tracking link
- SMS updates (if phone number provided)

## Delivery Issues

**Failed Delivery:** We'll attempt redelivery within 2 business days
**Damaged Packages:** Contact us immediately for replacement/refund

## International Shipping

**Customs & Duties:** Customer responsibility
**Delivery Times:**
- Europe: 7-14 business days
- Asia: 10-21 business days
- Other regions: 14-28 business days

## Contact Information

Shipping inquiries:
- Email: {{store.contactEmail}}
- Phone: {{store.contactPhone}}`,
}

export const getPolicyTemplate = (documentType: PolicyDocumentType): string =>
  POLICY_TEMPLATES[documentType] ?? ''
