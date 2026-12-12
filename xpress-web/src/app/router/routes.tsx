import { lazy } from 'react'
import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom'
import { AuthenticatedLayout } from '../layouts/AuthenticatedLayout'
import { WorkspaceLayout } from '../layouts/WorkspaceLayout'
import { PublicOnly } from './guards/PublicOnly'
import { RequireAuth } from './guards/RequireAuth'
import { RequireTermsAcceptance } from './guards/RequireTermsAcceptance'
import { SiteSlugOnly } from './guards/SiteSlugOnly'
import { PATHS } from './paths'
import { RouterRoot } from './RouterRoot'
import { routeErrorElement } from './route-error'
import { withSuspense } from './route-helpers'

const LoginPage = lazy(() => import('@/features/auth/pages/LoginPage'))
const CropperPage = lazy(() => import('@/features/cropper/pages/CropperPage'))
const PlansPage = lazy(() => import('@/features/plans/pages/PlansPage'))
const DomainCartPage = lazy(
  () => import('@/features/domain-cart/pages/DomainCartPage'),
)
const FormBuilderPage = lazy(
  () => import('@/features/forms/pages/FormBuilderPage'),
)
const PublicFormPage = lazy(
  () => import('@/features/forms/pages/PublicFormPage'),
)
const PreviewTargetPage = lazy(
  () => import('@/features/preview-target/pages/PreviewTargetPage'),
)
const OAuthConsentPage = lazy(() => import('@/features/oauth/pages/OAuthConsentPage'))
const RootRedirectPage = lazy(() => import('@/features/sites/pages/RootRedirectPage'))
const MySitesPage = lazy(() => import('@/features/sites/pages/MySitesPage'))
const SitePage = lazy(() => import('@/features/sites/pages/SitePage'))
const StoreDashboardSection = lazy(
  () => import('@/features/sites/dashboard/sections/StoreDashboardSection'),
)
const OrdersSection = lazy(() => import('@/features/sites/dashboard/sections/OrdersSection'))
const PendingReviewsSection = lazy(
  () => import('@/features/sites/dashboard/sections/PendingReviewsSection'),
)
const AnalyticsSection = lazy(
  () => import('@/features/sites/dashboard/sections/AnalyticsSection'),
)
const OrderDetailSection = lazy(
  () => import('@/features/sites/dashboard/sections/OrderDetailSection'),
)
const AbandonedCartsSection = lazy(
  () => import('@/features/sites/dashboard/sections/AbandonedCartsSection'),
)
const AbandonedCartDetailSection = lazy(
  () => import('@/features/sites/dashboard/sections/AbandonedCartDetailSection'),
)
const NewOrderSection = lazy(() => import('@/features/sites/dashboard/sections/NewOrderSection'))
const ProductsLayout = lazy(
  () => import('@/features/sites/dashboard/sections/ProductsLayout'),
)
const ProductsSection = lazy(
  () => import('@/features/sites/dashboard/sections/ProductsSection'),
)
const CategoriesSection = lazy(
  () => import('@/features/sites/dashboard/sections/CategoriesSection'),
)
const SocialLayout = lazy(
  () => import('@/features/sites/dashboard/sections/SocialLayout'),
)
const SocialSection = lazy(
  () => import('@/features/sites/dashboard/sections/SocialSection'),
)
const SocialSettingsSection = lazy(
  () => import('@/features/sites/dashboard/sections/social/SocialSettingsSection'),
)
const PostInsightsSection = lazy(
  () => import('@/features/sites/dashboard/sections/social/PostInsightsSection'),
)
const CategoryFormSection = lazy(
  () => import('@/features/sites/dashboard/sections/CategoryFormSection'),
)
const CategoryDetailSection = lazy(
  () => import('@/features/sites/dashboard/sections/CategoryDetailSection'),
)
const NewProductSection = lazy(
  () => import('@/features/sites/dashboard/sections/NewProductSection'),
)
const ProductImportSection = lazy(
  () => import('@/features/sites/dashboard/sections/ProductImportSection'),
)
const UnpublishedProductsSection = lazy(
  () => import('@/features/sites/dashboard/sections/UnpublishedProductsSection'),
)
const ProductDetailSection = lazy(
  () => import('@/features/sites/dashboard/sections/ProductDetailSection'),
)
const ProductVariantsSection = lazy(() =>
  import('@/features/sites/dashboard/sections/ProductVariantsSection').then((module) => ({
    default: module.ProductVariantsSection,
  })),
)
const ProductReviewsManageSection = lazy(() =>
  import('@/features/sites/dashboard/sections/ProductReviewsManageSection').then((module) => ({
    default: module.ProductReviewsManageSection,
  })),
)
const ProductComboOffersSection = lazy(
  () => import('@/features/sites/dashboard/sections/ProductComboOffersSection'),
)
const EditProductSection = lazy(
  () => import('@/features/sites/dashboard/sections/EditProductSection'),
)
const OffersSection = lazy(
  () => import('@/features/sites/dashboard/sections/offers/OffersSection'),
)
const ComboOffersSection = lazy(
  () => import('@/features/sites/dashboard/sections/offers/ComboOffersSection'),
)
const ComboOfferViewSection = lazy(
  () => import('@/features/sites/dashboard/sections/offers/ComboOfferViewSection'),
)
const OfferFormSection = lazy(
  () => import('@/features/sites/dashboard/sections/offers/OfferFormSection'),
)
const DesignSection = lazy(() => import('@/features/sites/dashboard/sections/DesignSection'))
const BasicInfoSection = lazy(
  () => import('@/features/sites/dashboard/sections/design/BasicInfoSection'),
)
const AnnouncementsSection = lazy(
  () => import('@/features/sites/dashboard/sections/design/AnnouncementsSection'),
)
const FaviconSeoSection = lazy(
  () => import('@/features/sites/dashboard/sections/design/FaviconSeoSection'),
)
const BrandingSection = lazy(
  () => import('@/features/sites/dashboard/sections/design/BrandingSection'),
)
const ProductSettingsSection = lazy(
  () => import('@/features/sites/dashboard/sections/design/ProductSettingsSection'),
)
const AddressContactSection = lazy(
  () => import('@/features/sites/dashboard/sections/design/AddressContactSection'),
)
const SocialLinksSection = lazy(
  () => import('@/features/sites/dashboard/sections/design/SocialLinksSection'),
)
const ChangeTemplateSection = lazy(
  () => import('@/features/sites/dashboard/sections/design/ChangeTemplateSection'),
)
const CustomTemplatesSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/CustomTemplatesSection'),
)
const SiteEditorPage = lazy(
  () => import('@/features/sites/dashboard/site-editor/SiteEditorPage'),
)
const SettingsSection = lazy(
  () => import('@/features/sites/dashboard/sections/SettingsSection'),
)
const PaymentMethodsSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/PaymentMethodsSection'),
)
const PaymentMethodConfigurationSection = lazy(
  () =>
    import('@/features/sites/dashboard/sections/settings/PaymentMethodConfigurationSection'),
)
const DiscountCouponsSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/DiscountCouponsSection'),
)
const CouponDetailSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/CouponDetailSection'),
)
const CouponFormSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/CouponFormSection'),
)
const ShippingDeliverySection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/ShippingDeliverySection'),
)
const DomesticDeliveryOptionSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/DomesticDeliveryOptionSection'),
)
const InternationalDeliveryOptionSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/InternationalDeliveryOptionSection'),
)
const CheckoutSettingsSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/CheckoutSettingsSection'),
)
const DomainsSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/DomainsSection'),
)
const TaxGstSettingsSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/TaxGstSettingsSection'),
)
const ReturnsPoliciesSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/ReturnsPoliciesSection'),
)
const PolicyDocumentEditorSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/PolicyDocumentEditorSection'),
)
const CollectionsSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/CollectionsSection'),
)
const CollectionFormSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/CollectionFormSection'),
)
const CollectionProductsSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/CollectionProductsSection'),
)
const BrowseIntegrationsSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/BrowseIntegrationsSection'),
)
const IntegrationDetailSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/IntegrationDetailSection'),
)
const CustomScriptSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/CustomScriptSection'),
)
const IntegrationSyncLogsSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/IntegrationSyncLogsSection'),
)
const TutorialVideosSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/TutorialVideosSection'),
)
const MyProfileSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/MyProfileSection'),
)
const TeamSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/TeamSection'),
)
const ApiKeysSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/ApiKeysSection'),
)
const AuditLogsSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/AuditLogsSection'),
)
const AccountDeletionSection = lazy(
  () => import('@/features/sites/dashboard/sections/settings/AccountDeletionSection'),
)
const AcceptInvitePage = lazy(
  () => import('@/features/sites/pages/AcceptInvitePage'),
)
const TemporarilyCloseStoreSection = lazy(
  () =>
    import('@/features/sites/dashboard/sections/settings/TemporarilyCloseStoreSection'),
)
const SiteSectionNotFoundPage = lazy(
  () => import('@/features/sites/dashboard/pages/SiteSectionNotFoundPage'),
)
const ForbiddenPage = lazy(() => import('./pages/ForbiddenPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))
const CreateSiteCallbackPage = lazy(() => import('@/features/sites/pages/CreateSiteCallbackPage'))
const CreateSiteSetupPage = lazy(() => import('@/features/sites/pages/CreateSiteSetupPage'))

const siteSectionChildren: RouteObject[] = [
  { index: true, element: withSuspense(<StoreDashboardSection />) },
  { path: 'orders/new', element: withSuspense(<NewOrderSection />) },
  { path: 'orders', element: withSuspense(<OrdersSection />) },
  { path: 'orders/:orderId', element: withSuspense(<OrderDetailSection />) },
  { path: 'abandoned-carts', element: withSuspense(<AbandonedCartsSection />) },
  {
    path: 'abandoned-carts/:cartId',
    element: withSuspense(<AbandonedCartDetailSection />),
  },
  { path: 'reviews', element: withSuspense(<PendingReviewsSection />) },
  { path: 'analytics', element: withSuspense(<AnalyticsSection />) },
  {
    path: 'products',
    element: withSuspense(<ProductsLayout />),
    children: [
      { index: true, element: withSuspense(<ProductsSection />) },
      { path: 'unpublished', element: withSuspense(<UnpublishedProductsSection />) },
    ],
  },
  { path: 'products/import', element: withSuspense(<ProductImportSection />) },
  { path: 'products/new', element: withSuspense(<NewProductSection />) },
  {
    path: 'products/:productId/variants',
    element: withSuspense(<ProductVariantsSection />),
  },
  {
    path: 'products/:productId/reviews',
    element: withSuspense(<ProductReviewsManageSection />),
  },
  {
    path: 'products/:productId/combo-offers',
    element: withSuspense(<ProductComboOffersSection />),
  },
  {
    path: 'products/:productId/edit',
    element: withSuspense(<EditProductSection />),
  },
  {
    path: 'products/:productId',
    element: withSuspense(<ProductDetailSection />),
  },
  { path: 'categories/new', element: withSuspense(<CategoryFormSection />) },
  {
    path: 'categories/:categoryId',
    element: withSuspense(<CategoryDetailSection />),
  },
  { path: 'categories', element: withSuspense(<CategoriesSection />) },
  {
    path: 'social',
    element: withSuspense(<SocialLayout />),
    children: [
      { index: true, element: withSuspense(<SocialSection />) },
      { path: 'settings', element: withSuspense(<SocialSettingsSection />) },
      { path: 'posts/:postId', element: withSuspense(<PostInsightsSection />) },
    ],
  },
  {
    path: 'offers',
    children: [
      { index: true, element: withSuspense(<OffersSection />) },
      { path: 'combos', element: withSuspense(<ComboOffersSection />) },
      { path: 'combos/new', element: withSuspense(<OfferFormSection />) },
      {
        path: 'combos/:offerId/edit',
        element: withSuspense(<OfferFormSection />),
      },
      {
        path: 'combos/:offerId',
        element: withSuspense(<ComboOfferViewSection />),
      },
    ],
  },
  {
    path: 'design',
    children: [
      { index: true, element: withSuspense(<DesignSection />) },
      { path: 'basic-info', element: withSuspense(<BasicInfoSection />) },
      {
        path: 'announcements',
        element: withSuspense(<AnnouncementsSection />),
      },
      { path: 'favicon-seo', element: withSuspense(<FaviconSeoSection />) },
      { path: 'branding', element: withSuspense(<BrandingSection />) },
      {
        path: 'product-settings',
        element: withSuspense(<ProductSettingsSection />),
      },
      {
        path: 'checkout-settings',
        element: withSuspense(<CheckoutSettingsSection />),
      },
      {
        path: 'address-contact',
        element: withSuspense(<AddressContactSection />),
      },
      { path: 'social-links', element: withSuspense(<SocialLinksSection />) },
      {
        path: 'change-template',
        element: withSuspense(<ChangeTemplateSection />),
      },
      { path: 'edit-website', element: withSuspense(<SiteEditorPage />) },
    ],
  },
  {
    path: 'settings',
    children: [
      { index: true, element: withSuspense(<SettingsSection />) },
      {
        path: 'custom-templates',
        element: withSuspense(<CustomTemplatesSection />),
      },
      {
        path: 'payment-methods',
        element: withSuspense(<PaymentMethodsSection />),
      },
      {
        path: 'payment-methods/:methodId',
        element: withSuspense(<PaymentMethodConfigurationSection />),
      },
      {
        path: 'discount-coupons',
        element: withSuspense(<DiscountCouponsSection />),
      },
      {
        path: 'discount-coupons/new',
        element: withSuspense(<CouponFormSection />),
      },
      {
        path: 'discount-coupons/:couponId/edit',
        element: withSuspense(<CouponFormSection />),
      },
      {
        path: 'discount-coupons/:couponId',
        element: withSuspense(<CouponDetailSection />),
      },
      {
        path: 'shipping-delivery',
        element: withSuspense(<ShippingDeliverySection />),
      },
      {
        path: 'shipping-delivery/domestic/new',
        element: withSuspense(<DomesticDeliveryOptionSection />),
      },
      {
        path: 'shipping-delivery/domestic/:optionId',
        element: withSuspense(<DomesticDeliveryOptionSection />),
      },
      {
        path: 'shipping-delivery/international',
        element: withSuspense(<InternationalDeliveryOptionSection />),
      },
      { path: 'domains', element: withSuspense(<DomainsSection />) },
      {
        path: 'tax-gst',
        element: withSuspense(<TaxGstSettingsSection />),
      },
      {
        path: 'returns-policies',
        element: withSuspense(<ReturnsPoliciesSection />),
      },
      {
        path: 'returns-policies/:documentType',
        element: withSuspense(<PolicyDocumentEditorSection />),
      },
      {
        path: 'collections',
        element: withSuspense(<CollectionsSection />),
      },
      {
        path: 'collections/new',
        element: withSuspense(<CollectionFormSection />),
      },
      {
        path: 'collections/:collectionId',
        element: withSuspense(<CollectionFormSection />),
      },
      {
        path: 'collections/:collectionId/products',
        element: withSuspense(<CollectionProductsSection />),
      },
      {
        path: 'integrations',
        element: withSuspense(<BrowseIntegrationsSection />),
      },
      {
        path: 'integrations/custom-script/:placement',
        element: withSuspense(<CustomScriptSection />),
      },
      {
        path: 'integrations/meta-cm/sync-logs',
        element: withSuspense(<IntegrationSyncLogsSection />),
      },
      {
        path: 'integrations/gmc/sync-logs',
        element: withSuspense(<IntegrationSyncLogsSection />),
      },
      {
        path: 'integrations/:integrationKey',
        element: withSuspense(<IntegrationDetailSection />),
      },
      {
        path: 'tips-tutorials',
        element: withSuspense(<TutorialVideosSection />),
      },
      { path: 'my-profile', element: withSuspense(<MyProfileSection />) },
      { path: 'team', element: withSuspense(<TeamSection />) },
      { path: 'api-keys', element: withSuspense(<ApiKeysSection />) },
      { path: 'audit-logs', element: withSuspense(<AuditLogsSection />) },
      {
        path: 'store-maintenance',
        element: withSuspense(<TemporarilyCloseStoreSection />),
      },
      {
        path: 'account-deletion',
        element: withSuspense(<AccountDeletionSection />),
      },
    ],
  },
  { path: '*', element: withSuspense(<SiteSectionNotFoundPage />) },
]

export const router = createBrowserRouter([
  {
    element: <RouterRoot />,
    errorElement: routeErrorElement,
    children: [
      {
        path: PATHS.login,
        element: withSuspense(
          <PublicOnly>
            <LoginPage />
          </PublicOnly>,
        ),
      },
      {
        path: PATHS.cropper,
        element: withSuspense(<CropperPage />),
      },
      {
        path: PATHS.plans,
        element: withSuspense(<PlansPage />),
      },
      {
        path: PATHS.domainCart,
        element: withSuspense(<DomainCartPage />),
      },
      {
        path: PATHS.formBuilder,
        element: withSuspense(<FormBuilderPage />),
      },
      {
        path: PATHS.publicForm,
        element: withSuspense(<PublicFormPage />),
      },
      {
        path: PATHS.previewTarget,
        element: withSuspense(<PreviewTargetPage />),
      },
      {
        path: PATHS.invite,
        element: withSuspense(<AcceptInvitePage />),
      },
      {
        path: PATHS.forbidden,
        element: withSuspense(<ForbiddenPage />),
      },
      {
        path: PATHS.notFound,
        element: withSuspense(<NotFoundPage />),
      },
      {
        element: (
          <RequireAuth>
            <RequireTermsAcceptance>
              <AuthenticatedLayout />
            </RequireTermsAcceptance>
          </RequireAuth>
        ),
        children: [
          {
            element: <WorkspaceLayout />,
            children: [
              { path: PATHS.root, element: withSuspense(<RootRedirectPage />) },
              { path: PATHS.sites, element: withSuspense(<MySitesPage />) },
              { path: PATHS.create, element: <Navigate to={PATHS.createSetup} replace /> },
            ],
          },
          { path: PATHS.createCallback, element: withSuspense(<CreateSiteCallbackPage />) },
          { path: PATHS.createSetup, element: withSuspense(<CreateSiteSetupPage />) },
          { path: PATHS.oauthConsent, element: withSuspense(<OAuthConsentPage />) },
          {
            path: '/:slug',
            element: withSuspense(
              <SiteSlugOnly>
                <SitePage />
              </SiteSlugOnly>,
            ),
            children: siteSectionChildren,
          },
        ],
      },
      {
        path: '*',
        element: withSuspense(<NotFoundPage />),
      },
    ],
  },
])
