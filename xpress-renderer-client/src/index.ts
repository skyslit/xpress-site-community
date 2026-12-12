// Export search functionality
export {
    SearchManager,
    initSearch,
    toggleMobileSearch,
    type Product
} from './features/search';

// Export cart functionality
export {
    CartManager,
    CartPageManager,
    initCart,
    initCartPage
} from './features/cart';

// Export combo offer modal
export {
    ComboOfferModal,
    openComboOfferModal,
    fetchComboOffers
} from './features/combo-offer-modal';

// Export confirmation dialog
export {
    confirmDialog
} from './features/confirm-dialog';

// Export products listing functionality
export {
    ProductsListingManager,
    initProductsListing
} from './features/list';

// Export checkout functionality
export {
    CheckoutManager,
    initCheckout
} from './features/checkout';

// Export product details functionality
export {
    ProductDetailsManager,
    initProductDetails
} from './features/product-details';

// Export customer reviews functionality
export {
    CustomerReviewsManager,
    initCustomerReviews
} from './features/customer-reviews';

// Export order details functionality
export {
    OrderDetailsManager,
    initOrderDetails,
    ORDER_CANCELLATION_REASONS,
    renderCancellationStatusHtml,
} from './features/order-details';

// Export footer functionality
export {
    FooterManager,
    initFooter
} from './features/footer';

// Export announcements functionality
export {
    initAnnouncements
} from './features/announcements';

// Export track order functionality
export {
    TrackOrderManager,
    initTrackOrder
} from './features/track-order';

// Export analytics functionality
export {
    AnalyticsManager,
    AnalyticsCore,
    initAnalytics
} from './features/analytics';
import { getAnalyticsManager } from './features/analytics';

// Export invoice pdf functionality
export {
    InvoicePdfManager,
    initInvoicePdf
} from './features/invoice-pdf';

// Export tooltip functionality
export {
    initTooltipHovers
} from './features/tooltips';

// Initialize search and cart when module is loaded
import { initSearch } from './features/search';
import { initCart, initCartPage } from './features/cart';
import { initProductsListing } from './features/list';
import { initCheckout } from './features/checkout';
import { initProductDetails } from './features/product-details';
import { initCustomerReviews } from './features/customer-reviews';
import { initFooter } from './features/footer';
import { initAnnouncements } from './features/announcements';
import { initTrackOrder } from './features/track-order';
import { initAnalytics } from './features/analytics';
import { initInvoicePdf } from './features/invoice-pdf';
import { initOrderDetails } from './features/order-details';
import { initDigitalDownloads } from './features/digital-downloads';
import { initClassNames } from './features/class-names';
import { initPreviewHelper } from './features/preview-helper';
import { initTooltipHovers } from './features/tooltips';
import { initSiteVideos } from './features/site-video';
import './components/countdown-timer';

globalThis.getAnalyticsManager = getAnalyticsManager;

let _cachedTrackerId: string | null = undefined;
globalThis.getTrackerId = function() {
    if (_cachedTrackerId !== undefined) {
        return _cachedTrackerId;
    }

    try {
        const u = new URL(window.location.href);
        if (u.searchParams.has('trk')) {
            window.localStorage.setItem('trk', u.searchParams.get('trk') || '');
        }
    } catch (e) { console.error(e); }
    
    _cachedTrackerId = window.localStorage.getItem('trk') || undefined;
    return _cachedTrackerId;
}

function bindStorefront() {
    initClassNames();
    initSiteVideos();
    initSearch();
    initCart();
    initCartPage();
    initProductsListing();
    initCheckout();
    initProductDetails();
    initCustomerReviews();
    initOrderDetails();
    initDigitalDownloads();
    initFooter();
    initAnnouncements();
    initTrackOrder();
    initAnalytics();
    initInvoicePdf();
    initTooltipHovers();
}

export function reinitializeStorefront() {
    bindStorefront();
}

// Initialize when DOM is ready (if in browser environment)
if (typeof document !== 'undefined') {
    const initialize = () => {
        bindStorefront();
        initPreviewHelper(reinitializeStorefront);
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initialize);
    } else {
        initialize();
    }
}