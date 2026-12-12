import type { ComponentType } from 'react'
import type { NotificationCardType } from '../../api/notifications.schemas'
import type { NotificationCardProps } from './NotificationCardShell'
import { DefaultNotificationCard } from './DefaultNotificationCard'
import { DomainRenewalNotificationCard } from './DomainRenewalNotificationCard'
import { PreviewOtpNotificationCard } from './PreviewOtpNotificationCard'
import { ProductViewNotificationCard } from './ProductViewNotificationCard'
import { SubscriptionAlertNotificationCard } from './SubscriptionAlertNotificationCard'

/**
 * Maps API `cardType` → card component.
 * Add a new file under `cards/` and register it here when the API adds a type.
 */
const notificationCards: Record<NotificationCardType, ComponentType<NotificationCardProps>> = {
  default: DefaultNotificationCard,
  product_view: ProductViewNotificationCard,
  domain_renewal: DomainRenewalNotificationCard,
  subscription_alert: SubscriptionAlertNotificationCard,
  preview_otp: PreviewOtpNotificationCard,
}

export function getNotificationCard(
  cardType: NotificationCardType,
): ComponentType<NotificationCardProps> {
  return notificationCards[cardType]
}
