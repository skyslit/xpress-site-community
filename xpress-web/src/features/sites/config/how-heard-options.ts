import type { HowHeardAboutUs } from '../api/sites.schemas'

export const HOW_HEARD_OPTIONS: { id: HowHeardAboutUs; name: string }[] = [
  { id: 'google-search', name: 'Google / Search' },
  { id: 'instagram', name: 'Instagram' },
  { id: 'facebook', name: 'Facebook' },
  { id: 'youtube', name: 'YouTube' },
  { id: 'whatsapp', name: 'WhatsApp' },
  { id: 'friend-referral', name: 'Friend / Referral' },
  { id: 'app-store', name: 'Play Store / App Store' },
  { id: 'other', name: 'Other' },
]
