// Product Details Manager
export class ProductDetailsManager {
    private productContainer: HTMLElement | null = null;
    private mainImage: HTMLElement | null = null;
    private thumbnails: NodeListOf<HTMLElement> | null = null;
    private tabButtons: NodeListOf<HTMLElement> | null = null;
    private tabContents: NodeListOf<HTMLElement> | null = null;
    private optionButtons: NodeListOf<HTMLElement> | null = null;
    private colorButtons: NodeListOf<HTMLElement> | null = null;
    private sizeButtons: NodeListOf<HTMLElement> | null = null;
    private quantityInput: HTMLInputElement | null = null;
    private quantityDisplay: HTMLElement | null = null;
    private stockDisplay: HTMLElement | null = null;
    private stockStatus: HTMLElement | null = null;
    private quantityDecreaseBtn: HTMLElement | null = null;
    private quantityIncreaseBtn: HTMLElement | null = null;
    private addToCartBtn: HTMLElement | null = null; // legacy: first add-to-cart found
    private addToCartButtons: NodeListOf<HTMLElement> | null = null;
    private activeAddToCartBtn: HTMLElement | null = null;
    private showStockOnStore: boolean = false;
    
    // Customization modal elements
    private customisationModal: HTMLElement | null = null;
    private customisationModalBackdrop: HTMLElement | null = null;
    private customisationTextarea: HTMLTextAreaElement | null = null;
    private customisationInput: HTMLInputElement | null = null;
    private confirmCustomisationBtn: HTMLElement | null = null;
    private closeCustomisationModalBtn: HTMLElement | null = null;
    private requiresCustomisation: boolean = false;
    private customisationRequired: boolean = false;
    private customisationLabel: string = 'Customization Details';
    private customisationError: HTMLElement | null = null;
    private customisationDesc: HTMLElement | null = null;
    private customisationLabelEl: HTMLElement | null = null;
    private customisationRequiredIndicator: HTMLElement | null = null;
    private skipCustomisationBtn: HTMLElement | null = null;
    private cancelCustomisationBtn: HTMLElement | null = null;
    
    private selectedOptionSlug: string | null = null;
    private selectedColor: string | null = null;
    private selectedSize: string | null = null;
    private quantity: number = 1;
    private minQuantity: number = 1;
    private productId: string | null = null;
    private productSlug: string | null = null;
    private optionTitleKey: string | null = null;
    private maxQuantity: number = 999;
    private hasProductOptions: boolean = false;
    private isDigital: boolean = false;
    private productInStock: boolean = false;
    private productStockCount: number = 0;
    private cart: any = null;
    
    // Related products elements
    private relatedSection: HTMLElement | null = null;
    private relatedGrid: HTMLElement | null = null;
    private relatedLoading: HTMLElement | null = null;
    private relatedEmpty: HTMLElement | null = null;
    private relatedTemplate: HTMLTemplateElement | null = null;

    private addToCartPendingSuccess = false;
    private addToCartButtonOriginalHtml: string | null = null;
    private addToCartSuccessTimeout: ReturnType<typeof setTimeout> | null = null;

    constructor() {
        this.init();
    }

    private init(): void {
        // Check if we're on the product details page
        this.productContainer = document.querySelector('[data-product-container]');
        if (!this.productContainer) {
            return; // Not on product details page
        }
        // Get product metadata from container
        if (this.productContainer) {
            this.hasProductOptions = this.productContainer.getAttribute('data-has-product-options') === 'true';
            this.isDigital = this.productContainer.getAttribute('data-product-is-digital') === 'true';
            this.productInStock = this.productContainer.getAttribute('data-product-in-stock') === 'true';
            const stockCountAttr = this.productContainer.getAttribute('data-product-stock-count');
            this.productStockCount = stockCountAttr ? parseInt(stockCountAttr) : 0;
            const minPurchaseQtyAttr = this.productContainer.getAttribute('data-min-purchase-qty');
            const parsedMinQty = minPurchaseQtyAttr ? parseInt(minPurchaseQtyAttr, 10) : 1;
            this.minQuantity = parsedMinQty >= 1 ? parsedMinQty : 1;
        }

        // Get product ID and slug from add to cart button(s)
        // Note: there are typically TWO buttons (desktop + mobile). We must support both.
        this.addToCartButtons = this.productContainer.querySelectorAll('[data-add-to-cart]');
        this.addToCartBtn = this.addToCartButtons && this.addToCartButtons.length > 0 ? this.addToCartButtons[0] : null;

        // Prefer metadata from first button (both usually have same productId/slug)
        if (this.addToCartBtn) {
            this.productId = this.addToCartBtn.getAttribute('data-product-id');
            this.productSlug = this.addToCartBtn.getAttribute('data-product-slug');
        }

        // Check if product is customisable (isCustomisable flag)
        // This determines if customization flow should be enabled
        const isCustomisable = Array.from(this.addToCartButtons || []).some(btn =>
            btn.hasAttribute('data-requires-customisation')
        );

        // Preload customisation requirement/label from any button
        const btnWithCustomisationMeta = Array.from(this.addToCartButtons || []).find(
            (btn) => btn.hasAttribute('data-customisation-required') || btn.hasAttribute('data-customisation-label')
        );
        
        let customisationRequiredFromAttr = false;
        if (btnWithCustomisationMeta) {
            const requiredAttr = btnWithCustomisationMeta.getAttribute('data-customisation-required');
            // Handle escaped quotes - sometimes the attribute value comes as "\"true\"" instead of "true"
            let cleanedAttr = requiredAttr || '';
            if (cleanedAttr) {
                // Remove escaped quotes (both \" and ")
                cleanedAttr = cleanedAttr.replace(/^["']|["']$/g, '').replace(/\\"/g, '').trim();
            }
            customisationRequiredFromAttr = cleanedAttr.toLowerCase() === 'true';
            
            const labelFromAttr = btnWithCustomisationMeta.getAttribute('data-customisation-label');
            if (labelFromAttr && labelFromAttr.trim()) {
                // Also clean the label from escaped quotes
                let cleanedLabel = labelFromAttr.replace(/^["']|["']$/g, '').replace(/\\"/g, '').trim();
                this.customisationLabel = cleanedLabel || labelFromAttr.trim();
            }
        }

        // Apply precedence rule: if both isCustomisable and customisationRequired are true, treat as mandatory
        // isCustomisable controls whether customization flow is enabled at all
        // customisationRequired controls whether it's mandatory (only meaningful when isCustomisable is true)
        // If isCustomisable is true but customisationRequired is false, customization is optional
        // If both are false, no customization flow
        this.requiresCustomisation = isCustomisable; // Only enable customization if isCustomisable is true
        // If customisationRequired is true AND isCustomisable is true, treat as mandatory
        this.customisationRequired = isCustomisable && customisationRequiredFromAttr;

        // Related products DOM
        this.relatedSection = document.querySelector('[data-related-products-section]');
        this.relatedGrid = document.querySelector('[data-related-products-grid]');
        this.relatedLoading = document.querySelector('[data-related-products-loading]');
        this.relatedEmpty = document.querySelector('[data-related-products-empty]');
        this.relatedTemplate = document.getElementById('relatedProductCardTemplate') as HTMLTemplateElement;

        // Get customization modal elements
        this.customisationModal = document.querySelector('[data-customisation-modal]');
        this.customisationModalBackdrop = document.querySelector('[data-customisation-modal-backdrop]');
        this.customisationTextarea = document.querySelector('[data-customisation-textarea]') as HTMLTextAreaElement;
        this.customisationInput = this.productContainer.querySelector('[data-customisation-input]') as HTMLInputElement;
        this.confirmCustomisationBtn = document.querySelector('[data-confirm-customisation]');
        this.closeCustomisationModalBtn = document.querySelector('[data-close-customisation-modal]');
        this.customisationError = document.querySelector('[data-customisation-error]');
        this.customisationDesc = document.querySelector('[data-customisation-modal-desc]');
        this.customisationLabelEl = document.querySelector('[data-customisation-modal-label]');
        this.customisationRequiredIndicator = document.querySelector('[data-customisation-required-indicator]');
        this.skipCustomisationBtn = document.querySelector('[data-skip-customisation]');
        this.cancelCustomisationBtn = document.querySelector('[data-cancel-customisation]');

        // If the template pre-renders a label into the modal, prefer that as the baseline
        const preRenderedLabel = this.customisationLabelEl?.textContent?.trim();
        if (preRenderedLabel && preRenderedLabel !== 'Customization Details') {
            this.customisationLabel = preRenderedLabel;
        }

        // Get elements
        this.mainImage = document.getElementById('mainImage');
        this.thumbnails = document.querySelectorAll('.thumbnail');
        this.tabButtons = document.querySelectorAll('.tab-button');
        this.tabContents = document.querySelectorAll('.tab-content');
        this.optionButtons = this.productContainer.querySelectorAll('[data-option-slug]');
        this.colorButtons = this.productContainer.querySelectorAll('[data-color-button]');
        this.sizeButtons = this.productContainer.querySelectorAll('[data-size-button]');
        this.quantityInput = this.productContainer.querySelector('[data-quantity-input]');
        this.quantityDisplay = this.productContainer.querySelector('[data-quantity-display]');
        this.stockDisplay = this.productContainer.querySelector('[data-stock-display]');
        this.stockStatus = this.productContainer.querySelector('[data-stock-status]');
        this.quantityDecreaseBtn = this.productContainer.querySelector('[data-quantity-decrease]');
        this.quantityIncreaseBtn = this.productContainer.querySelector('[data-quantity-increase]');
        
        this.showStockOnStore = this.productContainer.getAttribute('data-show-stock-on-store') === 'true';

        // Get max quantity from input
        if (this.quantityInput) {
            const max = this.quantityInput.getAttribute('max');
            this.maxQuantity = max ? parseInt(max) : 999;
            this.quantity = parseInt(this.quantityInput.value) || this.minQuantity;
        }

        // Get option title key from first option button
        if (this.optionButtons && this.optionButtons.length > 0) {
            this.optionTitleKey = this.optionButtons[0].getAttribute('data-option-title-key');
        }

        // Set initial selected option (check HTML pre-selected first, then first enabled option)
        if (this.optionButtons && this.optionButtons.length > 0) {
            const preSelected = Array.from(this.optionButtons).find(
                btn => btn.hasAttribute('data-option-selected') || btn.getAttribute('aria-selected') === 'true'
            );
            if (preSelected && !preSelected.hasAttribute('disabled')) {
                this.selectedOptionSlug = preSelected.getAttribute('data-option-slug');
            } else {
                const firstEnabled = Array.from(this.optionButtons).find(
                    btn => !btn.hasAttribute('disabled')
                );
                if (firstEnabled) {
                    this.selectedOptionSlug = firstEnabled.getAttribute('data-option-slug');
                }
            }
        }

        // Set initial selected color (check HTML pre-selected first, then first available color)
        if (this.colorButtons && this.colorButtons.length > 0) {
            const preSelected = Array.from(this.colorButtons).find(
                btn => btn.hasAttribute('data-color-selected')
            );
            if (preSelected && !preSelected.hasAttribute('disabled')) {
                const colorValue = preSelected.getAttribute('data-color-value');
                const colorName = preSelected.getAttribute('data-color-name');
                this.selectedColor = colorValue || colorName || null;
            } else {
                const firstAvailable = Array.from(this.colorButtons).find(
                    btn => !btn.hasAttribute('disabled')
                );
                if (firstAvailable) {
                    const colorValue = firstAvailable.getAttribute('data-color-value');
                    const colorName = firstAvailable.getAttribute('data-color-name');
                    this.selectedColor = colorValue || colorName || null;
                }
            }
        }

        // Set initial selected size (check HTML pre-selected first, then first size)
        if (this.sizeButtons && this.sizeButtons.length > 0) {
            const preSelected = Array.from(this.sizeButtons).find(
                btn => btn.hasAttribute('data-size-selected') || btn.getAttribute('aria-selected') === 'true'
            );
            if (preSelected) {
                this.selectedSize = preSelected.getAttribute('data-size');
            } else {
                const firstSize = this.sizeButtons[0];
                this.selectedSize = firstSize.getAttribute('data-size');
            }
        }

        // Attach event listeners
        this.attachEventListeners();
        this.initAddToCartSuccessUi();
        
        // Initialize visual selection state
        this.initializeVariantSelection();
        
        // Update stock-based UI state
        this.updateStockBasedUI();
        
        // Load cart to calculate available stock
        this.loadCart();
        
        // Fetch and render related products
        this.initRelatedProducts();
    }

    private attachEventListeners(): void {
        // Thumbnail image switching
        if (this.thumbnails) {
            this.thumbnails.forEach(thumb => {
                thumb.addEventListener('click', () => this.handleThumbnailClick(thumb));
            });
        }

        // Tab switching
        if (this.tabButtons) {
            this.tabButtons.forEach(button => {
                button.addEventListener('click', () => this.handleTabClick(button));
            });
        }

        // Product option selection
        if (this.optionButtons) {
            this.optionButtons.forEach(button => {
                button.addEventListener('click', () => this.handleOptionClick(button));
            });
        }

        // Color selection
        if (this.colorButtons) {
            this.colorButtons.forEach(button => {
                button.addEventListener('click', () => this.handleColorClick(button));
            });
        }

        // Size selection
        if (this.sizeButtons) {
            this.sizeButtons.forEach(button => {
                button.addEventListener('click', () => this.handleSizeClick(button));
            });
        }

        // Quantity button handlers (use capture phase to intercept before CartManager)
        if (this.quantityDecreaseBtn) {
            this.quantityDecreaseBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.handleQuantityDecrease();
            }, true);
        }

        if (this.quantityIncreaseBtn) {
            this.quantityIncreaseBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.handleQuantityIncrease();
            }, true);
        }

        // Quantity input change handler
        if (this.quantityInput) {
            this.quantityInput.addEventListener('change', () => {
                this.handleQuantityChange();
            });
        }

        // Handle add to cart button click - intercept if customization is enabled (desktop + mobile)
        // Intercept if product is customisable OR if customization is required
        if (this.addToCartButtons && this.addToCartButtons.length > 0 && this.requiresCustomisation) {
            // Use capture phase to intercept before CartManager
            this.addToCartButtons.forEach((btn) => {
                // Intercept if button has customization flag (isCustomisable) or if customization is required
                if (btn.hasAttribute('data-requires-customisation') || this.customisationRequired) {
                    btn.addEventListener('click', (e) => this.handleAddToCartClick(e), true);
                }
            });
        }

        // Handle Buy Now the same way when customization is enabled - show modal, then trigger button on confirm
        if (this.requiresCustomisation && this.productContainer) {
            const buyNowButtons = this.productContainer.querySelectorAll('[data-buy-now]');
            buyNowButtons.forEach((btn) => {
                if (btn.hasAttribute('data-requires-customisation') || this.customisationRequired) {
                    btn.addEventListener('click', (e) => this.handleAddToCartClick(e), true);
                }
            });
        }

        // Customization modal event listeners
        if (this.confirmCustomisationBtn) {
            this.confirmCustomisationBtn.addEventListener('click', () => this.handleConfirmCustomisation());
        }

        if (this.skipCustomisationBtn) {
            this.skipCustomisationBtn.addEventListener('click', () => this.handleSkipCustomisation());
        }

        if (this.cancelCustomisationBtn) {
            this.cancelCustomisationBtn.addEventListener('click', () => this.hideCustomisationModal());
        }

        if (this.closeCustomisationModalBtn) {
            this.closeCustomisationModalBtn.addEventListener('click', () => this.hideCustomisationModal());
        }

        if (this.customisationModalBackdrop) {
            this.customisationModalBackdrop.addEventListener('click', () => this.hideCustomisationModal());
        }

        // Close modal on Escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.customisationModal && !this.customisationModal.classList.contains('hidden')) {
                this.hideCustomisationModal();
            }
        });

        // Clear customisation error when user types
        if (this.customisationTextarea) {
            this.customisationTextarea.addEventListener('input', () => {
                this.setCustomisationError(null);
                this.updateCustomisationConfirmState();
            });

            // Don't show error on blur - only show when Continue button is clicked without text
            // This provides better UX as users can click Cancel without seeing an error
        }

        // Listen for cart updates to refresh available stock
        // Use a bound function to maintain 'this' context
        const handleCartUpdate = () => {
            this.handleAddToCartSuccessUi();
            // Small delay to ensure cart API has updated
            setTimeout(() => {
                this.loadCart();
            }, 150);
        };
        document.addEventListener('cart-updated', handleCartUpdate);
        
        // Store the handler so we can remove it if needed (for cleanup)
        (this as any)._cartUpdateHandler = handleCartUpdate;
        
        // Also listen for visibility change to refresh cart when page becomes visible
        // This handles the case where user switches tabs/windows and comes back
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) {
                this.loadCart();
            }
        });
    }

    private initAddToCartSuccessUi(): void {
        const btn = this.addToCartBtn;
        if (!btn || !btn.querySelector('[data-add-to-cart-success]')) return;

        this.addToCartButtonOriginalHtml = btn.innerHTML;

        btn.addEventListener('click', () => {
            if (!btn.hasAttribute('disabled') && btn.getAttribute('data-stock-disabled') !== 'true') {
                this.addToCartPendingSuccess = true;
            }
        }, true);
    }

    private handleAddToCartSuccessUi(): void {
        if (!this.addToCartPendingSuccess || !this.addToCartBtn || !this.addToCartButtonOriginalHtml) {
            return;
        }

        this.addToCartPendingSuccess = false;
        const btn = this.addToCartBtn;

        btn.innerHTML = this.addToCartButtonOriginalHtml;
        btn.setAttribute('data-added-success', 'true');
        btn.removeAttribute('data-loading');

        if (this.addToCartSuccessTimeout) {
            clearTimeout(this.addToCartSuccessTimeout);
        }

        this.addToCartSuccessTimeout = setTimeout(() => {
            btn.removeAttribute('data-added-success');
            this.addToCartSuccessTimeout = null;
        }, 5000);
    }

    private setRelatedLoading(isLoading: boolean): void {
        if (this.relatedLoading) {
            this.relatedLoading.classList.toggle('hidden', !isLoading);
        }
    }

    private showRelatedSection(): void {
        if (this.relatedSection) {
            this.relatedSection.classList.remove('hidden');
        }
    }

    private hideRelatedSection(): void {
        if (this.relatedSection) {
            this.relatedSection.classList.add('hidden');
        }
    }

    private setRelatedEmpty(isEmpty: boolean): void {
        if (this.relatedEmpty) {
            this.relatedEmpty.classList.toggle('hidden', !isEmpty);
        }
    }

    private async initRelatedProducts(): Promise<void> {
        // If template/section doesn't exist, skip (template might be customized)
        if (!this.relatedSection || !this.relatedGrid || !this.relatedTemplate) return;

        // Require slug to fetch related products
        if (!this.productSlug) {
            this.hideRelatedSection();
            return;
        }

        try {
            this.showRelatedSection();
            this.setRelatedEmpty(false);
            this.setRelatedLoading(true);
            this.relatedGrid.innerHTML = '';

            const url = new URL('/store/products/related', window.location.origin);
            url.searchParams.set('slug', this.productSlug);
            url.searchParams.set('limit', '8');

            const response = await fetch(url.toString());
            if (!response.ok) {
                throw new Error(`Failed to fetch related products: ${response.statusText}`);
            }

            const data = await response.json();
            const relatedProducts = (data && data.relatedProducts) ? data.relatedProducts : [];

            if (!Array.isArray(relatedProducts) || relatedProducts.length === 0) {
                // Hide whole section when nothing to show
                this.hideRelatedSection();
                return;
            }

            this.renderRelatedProducts(relatedProducts);
        } catch (e) {
            console.error('Error loading related products:', e);
            // Fail silently: hide section to avoid broken UI
            this.hideRelatedSection();
        } finally {
            this.setRelatedLoading(false);
        }
    }

    private renderRelatedProducts(products: any[]): void {
        if (!this.relatedGrid || !this.relatedTemplate) return;

        this.relatedGrid.innerHTML = '';

        products.forEach((product: any) => {
            const productElement = this.relatedTemplate!.content.cloneNode(true) as DocumentFragment;
            const productLink = productElement.querySelector('[data-product-link]') as HTMLAnchorElement;
            const productImageContainer = productElement.querySelector('.product-image-container') as HTMLElement;
            const productImagePlaceholder = productElement.querySelector('[data-product-image-placeholder]') as HTMLElement;
            const productName = productElement.querySelector('[data-product-name]');
            const productBrand = productElement.querySelector('[data-product-brand]');
            const productPrice = productElement.querySelector('[data-product-price]');
            const productOriginalPrice = productElement.querySelector('[data-product-original-price]');
            const productPriceRow = productElement.querySelector('[data-product-price-row]') as HTMLElement | null;
            const productBadges = productElement.querySelector('[data-product-badges]');
            const productSoldOutOverlay = productElement.querySelector('[data-product-sold-out-overlay]');
            const productOutOfStockLabel = productElement.querySelector('[data-product-out-of-stock] span');
            const productRating = productElement.querySelector('[data-product-rating]') as HTMLElement | null;
            const productRatingValue = productElement.querySelector('[data-product-rating-value]');
            const productRatingCount = productElement.querySelector('[data-product-rating-count]');

            // Link
            if (productLink && product.slug) {
                productLink.href = `/products/${product.slug}`;
            }

            // Images - render up to 2 images (matching list page)
            const siteId = (product as any).siteId;

            if (productImageContainer) {
                productImageContainer.innerHTML = '';
            }

            const rawImageUrls = Array.isArray((product as any).imageUrls)
                ? (product as any).imageUrls
                : [];

            let imagesForRender: { url: string; fitMode?: string }[] = [];

            if (rawImageUrls.length > 0) {
                imagesForRender = rawImageUrls
                    .map((img: any) => {
                        if (!img || typeof img.url !== 'string') return null;
                        return { url: img.url, fitMode: img.fitMode || 'cover' };
                    })
                    .filter(Boolean) as { url: string; fitMode?: string }[];
            } else if (product.images && product.images.length > 0 && siteId) {
                imagesForRender = (product.images as string[]).map((imageId) => ({
                    url: (window as any).__getAssetUrl(siteId, imageId),
                    fitMode: 'cover',
                }));
            }

            if (imagesForRender.length > 0 && productImageContainer) {
                const imagesToRender = imagesForRender.slice(0, 2);
                imagesToRender.forEach((imgData, index) => {
                    const img = document.createElement('img');
                    img.src = imgData.url;
                    img.alt = product.name || 'Product';
                    const objectClass =
                        imgData.fitMode === 'fit' ? 'object-contain' : 'object-cover';
                    img.className = `product-image absolute inset-0 w-full h-full ${objectClass} transition-transform duration-300 ease-in-out`;

                    if (index === 0) {
                        img.style.transform = 'translateX(0)';
                    } else {
                        img.style.transform = 'translateX(100%)';
                    }

                    productImageContainer.appendChild(img);
                });

                if (productImagePlaceholder) {
                    productImagePlaceholder.classList.add('hidden');
                }
            } else {
                if (productImageContainer) {
                    productImageContainer.innerHTML = '';
                }
                if (productImagePlaceholder) {
                    productImagePlaceholder.classList.remove('hidden');
                }
            }

            // Name + brand
            if (productName) productName.textContent = product.name || 'Product';
            if (productBrand) {
                productBrand.textContent = product.brand || '';
                if (!product.brand) productBrand.classList.add('hidden');
            }

            // Prices
            const price = parseFloat(product.price) || 0;
            const hideProductPrice = product.hideProductPrice;

            productPriceRow?.classList.toggle('hidden', hideProductPrice);

            if (!hideProductPrice) {
                if (productPrice) {
                    const formattedPrice = price.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
                    productPrice.textContent = formattedPrice;
                }
                if (product.originalPrice) {
                    const originalPrice = parseFloat(product.originalPrice);
                    if (originalPrice > price && productOriginalPrice) {
                        const formattedOriginalPrice = originalPrice.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
                        productOriginalPrice.textContent = formattedOriginalPrice;
                        productOriginalPrice.classList.remove('hidden');
                    }
                }
            }

            if (productOutOfStockLabel) {
                productOutOfStockLabel.textContent =
                    product.isDigital === true ? 'PRODUCT UNAVAILABLE' : 'OUT OF STOCK';
            }

            // Sold out indicators (matching list.ts behavior)
            if (!product.inStock) {
                // Set data attribute for CSS styling
                if (productLink) {
                    productLink.setAttribute('data-out-of-stock', 'true');
                }
                // Show centered OUT OF STOCK overlay
                if (productSoldOutOverlay) {
                    productSoldOutOverlay.classList.remove('hidden');
                }
            } else {
                // Remove data attribute for in-stock products
                if (productLink) {
                    productLink.removeAttribute('data-out-of-stock');
                }
                // Hide overlay for in-stock products
                if (productSoldOutOverlay) {
                    productSoldOutOverlay.classList.add('hidden');
                }
            }

            // Badges (same logic as listing)
            if (productBadges) {
                productBadges.innerHTML = '';
                const isOnSale = product.isOnSale === true;

                if (isOnSale && product.inStock) {
                    const badge = document.createElement('span');
                    badge.className = 'bg-red-500 text-white text-[9px] lg:text-xs font-ibm-plex-sans font-semibold uppercase px-1 lg:px-2 py-1 ';
                    badge.textContent = 'SALE';
                    productBadges.appendChild(badge);
                } else if (product.inStock && product.originalPrice && parseFloat(product.originalPrice) > price) {
                    const originalPrice = parseFloat(product.originalPrice);
                    const discountPercent = Math.round(((originalPrice - price) / originalPrice) * 100);
                    const badge = document.createElement('span');
                    badge.className = 'bg-red-600 text-white text-[9px] lg:text-xs font-ibm-plex-sans font-semibold uppercase px-1 lg:px-2 py-1 ';
                    badge.textContent = `${discountPercent}% OFF`;
                    productBadges.appendChild(badge);
                }

                if (product.isNew && product.inStock) {
                    const badge = document.createElement('span');
                    badge.className = 'bg-[#daff0f] text-[#2c2c2c] text-[9px] lg:text-xs font-ibm-plex-sans font-semibold uppercase px-1 lg:px-2 py-1 ';
                    badge.textContent = 'NEW!';
                    productBadges.appendChild(badge);
                }

                if (product.isDigital === true) {
                    const badge = document.createElement('span');
                    badge.className = 'bg-[#2563EB] text-white text-[9px] lg:text-xs font-ibm-plex-sans font-semibold uppercase px-1 lg:px-2 py-1 ';
                    badge.textContent = 'DIGITAL';
                    productBadges.appendChild(badge);
                }

                if (product.isCustomisable && product.inStock) {
                    const badge = document.createElement('span');
                    badge.className = 'bg-[#985AED] text-white text-[9px] lg:text-xs font-ibm-plex-sans font-semibold uppercase px-1 lg:px-2 py-1 ';
                    badge.textContent = 'CUSTOMISABLE';
                    productBadges.appendChild(badge);
                }
            }

            if (productRating) {
                const { avgRating = 0, totalReviews = 0 } = product.customerRatings || {};
                if (productRatingValue) productRatingValue.textContent = avgRating;
                if (productRatingCount) productRatingCount.textContent = totalReviews;
                if (totalReviews > 0) {
                    productRating.classList.remove('hidden');
                    productRating.classList.add('flex');
                }
            }

            this.relatedGrid!.appendChild(productElement);
        });
    }

    private handleThumbnailClick(thumb: HTMLElement): void {
        const imageIndex = parseInt(thumb.getAttribute('data-image-index') || '0');

        const splideRoot = document.querySelector('[data-product-image-splide]') as
            | (HTMLElement & { _productImageSplide?: { go: (index: number) => void } })
            | null;
        if (splideRoot?._productImageSplide) {
            splideRoot._productImageSplide.go(imageIndex);
        }

        // Update active thumbnail
        if (this.thumbnails) {
            this.thumbnails.forEach(t => {
                t.classList.remove('active', 'border-black');
                t.classList.add('border-gray-200');
            });
        }
        thumb.classList.add('active', 'border-black');
        thumb.classList.remove('border-gray-200');

        // Single-image fallback when Splide is not used
        if (!splideRoot?._productImageSplide && this.mainImage && this.mainImage.tagName === 'IMG') {
            const clickedImg = thumb.querySelector('img');
            if (clickedImg) {
                const mainImgEl = this.mainImage as HTMLImageElement;
                mainImgEl.src = clickedImg.src;

                // Sync fit behavior with clicked thumbnail using its data-fit-mode
                const fitMode = clickedImg.getAttribute('data-fit-mode') || 'cover';
                mainImgEl.classList.remove('object-cover', 'object-contain');
                if (fitMode === 'fit') {
                    mainImgEl.classList.add('object-contain');
                } else {
                    mainImgEl.classList.add('object-cover');
                }
            }
        }
    }

    private handleTabClick(button: HTMLElement): void {
        const tabName = button.getAttribute('data-tab');
        if (!tabName) return;
        
        // Update active tab button
        if (this.tabButtons) {
            this.tabButtons.forEach(btn => {
                btn.classList.remove('active', 'border-black', 'text-black');
                // keep spacing consistent and hide underline when inactive
                btn.classList.add('text-gray-500', 'border-transparent');
            });
        }
        button.classList.add('active', 'border-black', 'text-black');
        button.classList.remove('border-transparent');
        button.classList.remove('text-gray-500');
        
        // Update tab content
        if (this.tabContents) {
            this.tabContents.forEach(content => {
                content.classList.add('hidden');
            });
        }
        const targetContent = document.querySelector(`[data-tab-content="${tabName}"]`);
        if (targetContent) {
            targetContent.classList.remove('hidden');
        }
    }

    private handleOptionClick(button: HTMLElement): void {
        if (button.hasAttribute('disabled')) return;
        
        const optionSlug = button.getAttribute('data-option-slug');
        if (!optionSlug) return;
        
        // Update active state
        if (this.optionButtons) {
            this.optionButtons.forEach(btn => {
                btn.classList.remove('border-primary', 'border-black');
                btn.classList.add('border-gray-200');
                btn.removeAttribute('aria-selected');
                btn.removeAttribute('data-option-selected');
            });
        }
        button.classList.add('border-primary');
        button.classList.remove('border-gray-200', 'border-gray-300');
        button.setAttribute('aria-selected', 'true');
        button.setAttribute('data-option-selected', 'true');
        
        // Update selected option
        this.selectedOptionSlug = optionSlug;
        
        // Reload cart to get updated quantities for new variant
        this.loadCart();
    }

    private handleColorClick(button: HTMLElement): void {
        if (button.hasAttribute('disabled')) return;
        
        const colorValue = button.getAttribute('data-color-value');
        const colorName = button.getAttribute('data-color-name');
        
        // Update active state
        if (this.colorButtons) {
            this.colorButtons.forEach(btn => {
                btn.classList.remove('ring-2', 'ring-primary', 'ring-offset-2', 'border-primary');
                btn.classList.add('border-gray-200');
                btn.removeAttribute('data-color-selected');
            });
        }
        button.classList.add('ring-2', 'ring-primary', 'ring-offset-2', 'border-primary');
        button.classList.remove('border-gray-200');
        button.setAttribute('data-color-selected', 'true');
        
        // Update selected color
        this.selectedColor = colorValue || colorName || null;
    }

    private handleSizeClick(button: HTMLElement): void {
        const size = button.getAttribute('data-size');
        if (!size) return;
        
        // Update active state
        if (this.sizeButtons) {
            this.sizeButtons.forEach(btn => {
                btn.classList.remove('border-primary');
                btn.classList.add('border-gray-200');
                btn.removeAttribute('aria-selected');
                btn.removeAttribute('data-size-selected');
            });
        }
        button.classList.add('border-primary');
        button.classList.remove('border-gray-200');
        button.setAttribute('aria-selected', 'true');
        button.setAttribute('data-size-selected', 'true');
        
        // Update selected size
        this.selectedSize = size;
    }

    private initializeVariantSelection(): void {
        // Initialize color selection
        if (this.colorButtons && this.selectedColor) {
            const selectedColorBtn = Array.from(this.colorButtons).find(btn => {
                const colorValue = btn.getAttribute('data-color-value');
                const colorName = btn.getAttribute('data-color-name');
                return (colorValue && colorValue === this.selectedColor) || 
                       (colorName && colorName === this.selectedColor);
            });
            if (selectedColorBtn && !selectedColorBtn.hasAttribute('disabled')) {
                selectedColorBtn.classList.add('ring-2', 'ring-primary', 'ring-offset-2', 'border-primary');
                selectedColorBtn.classList.remove('border-gray-200');
                selectedColorBtn.setAttribute('data-color-selected', 'true');
            }
        }

        // Initialize size selection
        if (this.sizeButtons && this.selectedSize) {
            const selectedSizeBtn = Array.from(this.sizeButtons).find(btn => 
                btn.getAttribute('data-size') === this.selectedSize
            );
            if (selectedSizeBtn) {
                selectedSizeBtn.classList.add('border-primary');
                selectedSizeBtn.classList.remove('border-gray-200');
                selectedSizeBtn.setAttribute('aria-selected', 'true');
                selectedSizeBtn.setAttribute('data-size-selected', 'true');
            }
        }

        // Initialize option selection
        if (this.optionButtons && this.selectedOptionSlug) {
            const selectedOptionBtn = Array.from(this.optionButtons).find(btn => 
                btn.getAttribute('data-option-slug') === this.selectedOptionSlug
            );
            if (selectedOptionBtn && !selectedOptionBtn.hasAttribute('disabled')) {
                selectedOptionBtn.classList.add('border-primary');
                selectedOptionBtn.classList.remove('border-gray-200', 'border-gray-300');
                selectedOptionBtn.setAttribute('aria-selected', 'true');
                selectedOptionBtn.setAttribute('data-option-selected', 'true');
            }
        }
    }

    private handleQuantityChange(): void {
        if (!this.quantityInput) return;
        
        const availableStock = this.getAvailableStock();
        const value = parseInt(this.quantityInput.value) || this.minQuantity;
        // Clamp to available stock (or maxQuantity if no stock limit)
        const maxAllowed = availableStock > 0 ? availableStock : this.maxQuantity;
        const clampedValue = Math.max(this.minQuantity, Math.min(maxAllowed, value));
        
        if (clampedValue !== value) {
            this.quantityInput.value = clampedValue.toString();
        }
        
        this.quantity = clampedValue;
        
        // Update UI state after quantity change
        this.updateStockBasedUI();
    }

    private handleQuantityInput(): void {
        // Allow typing, validation happens on change
    }

    private handleQuantityDecrease(): void {
        if (!this.quantityInput) return;
        
        const currentValue = parseInt(this.quantityInput.value) || this.minQuantity;
        const newValue = Math.max(this.minQuantity, currentValue - 1);
        
        this.quantityInput.value = newValue.toString();
        this.quantity = newValue;
        
        // Update UI state after quantity change
        this.updateStockBasedUI();
    }

    private handleQuantityIncrease(): void {
        if (!this.quantityInput) return;
        
        const currentValue = parseInt(this.quantityInput.value) || this.minQuantity;
        const availableStock = this.getAvailableStock();
        // Only allow increasing if there's available stock
        const newValue = availableStock >= this.minQuantity ? Math.min(availableStock, currentValue + 1) : currentValue;
        
        this.quantityInput.value = newValue.toString();
        this.quantity = newValue;
        
        // Update UI state after quantity change
        this.updateStockBasedUI();
    }

    private async loadCart(): Promise<void> {
        try {
            const cartId = this.getCartId();
            if (!cartId) {
                this.cart = null;
                this.updateStockBasedUI();
                return;
            }

            const response = await fetch(`/store/cart?cartId=${cartId}`);
            if (response.ok) {
                const data = await response.json();
                this.cart = data.cart;
                // Update cart count in header
                this.updateCartCountInHeader();
                // Force UI update immediately after cart loads
                this.updateStockBasedUI();
            } else {
                this.cart = null;
                this.updateCartCountInHeader();
                this.updateStockBasedUI();
            }
        } catch (error) {
            console.error('Error loading cart:', error);
            this.cart = null;
            this.updateCartCountInHeader();
            this.updateStockBasedUI();
        }
    }

    private updateCartCountInHeader(): void {
        // Calculate cart item count
        let count = 0;
        if (this.cart && this.cart.items) {
            count = this.cart.items.reduce((total: number, item: any) => total + (item.quantity || 0), 0);
        }
        
        // Update all cart count elements in header
        const cartCountElements = document.querySelectorAll('[data-cart-count]');
        cartCountElements.forEach(element => {
            element.textContent = count.toString();
            // Hide if count is 0
            if (count === 0) {
                element.classList.add('hidden');
            } else {
                element.classList.remove('hidden');
            }
        });
    }

    private getCartId(): string | null {
        const match = document.cookie.match(/cartId=([^;]+)/);
        return match ? match[1] : null;
    }

    private getCartQuantityForCurrentSelection(): number {
        if (!this.cart || !this.cart.items || !this.productId) {
            return 0;
        }

        return this.cart.items
            .filter((item: any) => {
                // Match by product ID
                if (item.productId !== this.productId) {
                    return false;
                }
                
                // If product has options, match by optionSlug
                if (this.hasProductOptions && this.selectedOptionSlug) {
                    return item.extras?.optionSlug === this.selectedOptionSlug;
                }
                
                // For products without options, match items without optionSlug or with matching optionSlug
                // This handles cases where there's a default option even when hasProductOptions is false
                const itemOptionSlug = item.extras?.optionSlug;
                if (this.selectedOptionSlug) {
                    return itemOptionSlug === this.selectedOptionSlug;
                }
                // If no option selected, match items without optionSlug
                return !itemOptionSlug;
            })
            .reduce((total: number, item: any) => total + (item.quantity || 0), 0);
    }

    private getSelectedOptionButton(): HTMLElement | null {
        if (!this.optionButtons || this.optionButtons.length === 0) return null;

        if (this.selectedOptionSlug) {
            const bySlug = Array.from(this.optionButtons).find(
                btn => btn.getAttribute('data-option-slug') === this.selectedOptionSlug
            );
            if (bySlug) return bySlug;
        }

        const preSelected = Array.from(this.optionButtons).find(
            btn => btn.hasAttribute('data-option-selected') || btn.getAttribute('aria-selected') === 'true'
        );
        if (preSelected) return preSelected;

        return Array.from(this.optionButtons).find(btn => !btn.hasAttribute('disabled')) || null;
    }

    private getOptionStockFromButton(button: HTMLElement | null): number {
        if (!button) return 0;
        const stockAttr = button.getAttribute('data-option-stock');
        const inStockAttr = button.getAttribute('data-option-in-stock');
        if (stockAttr === null) return 0;
        const stock = parseInt(stockAttr, 10) || 0;
        return inStockAttr === 'true' && stock > 0 ? stock : 0;
    }

    private getTotalStock(): number {
        if (this.hasProductOptions) {
            return this.getOptionStockFromButton(this.getSelectedOptionButton());
        }
        return this.productStockCount > 0 ? this.productStockCount : 0;
    }

    private getAvailableStock(): number {
        if (this.isDigital) {
            return this.productInStock ? 1 : 0;
        }
        const totalStock = this.getTotalStock();
        const cartQuantity = this.getCartQuantityForCurrentSelection();
        return Math.max(0, totalStock - cartQuantity);
    }

    private isInStock(): boolean {
        // Check available stock (which already accounts for cart quantities)
        const availableStock = this.getAvailableStock();
        return availableStock >= this.minQuantity;
    }

    private getStockLevel(count: number): 'high' | 'low' {
        return count > 100 ? 'high' : 'low';
    }

    private getStockProgressPercent(count: number): number {
        if (count > 100) return 80;
        if (count >= 50) return 40;
        if (count > 10) return 25;
        return 8;
    }

    private getStockInMessage(count: number): string {
        return count > 100
            ? `${count} items in stock & ready to ship!`
            : `Hurry, only ${count} items in stock!`;
    }

    private applyStockInUI(stockInEl: Element, count: number): void {
        const progress = this.getStockProgressPercent(count);
        stockInEl.setAttribute('data-stock-level', this.getStockLevel(count));
        const messageEl = stockInEl.querySelector('[data-stock-message]');
        const progressEl = stockInEl.querySelector('[data-stock-progress]') as HTMLElement | null;
        const progressBar = stockInEl.querySelector('[role="progressbar"]');
        if (messageEl) {
            messageEl.textContent = this.getStockInMessage(count);
        }
        if (progressEl) progressEl.style.setProperty('--stock-progress', String(progress));
        if (progressBar) progressBar.setAttribute('aria-valuenow', String(progress));
    }

    private updateStockBasedUI(): void {
        const inStock = this.isInStock();
        const availableStock = this.getAvailableStock();

        // Update max quantity based on available stock
        if (this.quantityInput) {
            this.quantityInput.setAttribute('min', this.minQuantity.toString());
            const maxStock = availableStock > 0 ? availableStock : 999;
            this.quantityInput.setAttribute('max', maxStock.toString());
            this.maxQuantity = maxStock;

            // Ensure current quantity doesn't exceed available stock or fall below min
            const currentQty = parseInt(this.quantityInput.value) || this.minQuantity;
            if (currentQty > maxStock && maxStock > 0) {
                this.quantityInput.value = maxStock.toString();
                this.quantity = maxStock;
            } else if (currentQty < this.minQuantity) {
                this.quantityInput.value = this.minQuantity.toString();
                this.quantity = this.minQuantity;
            }

            // Update disabled state based on available stock
            if (availableStock >= this.minQuantity) {
                this.quantityInput.removeAttribute('disabled');
            } else {
                this.quantityInput.setAttribute('disabled', 'disabled');
            }
        }

        // Update quantity decrease button
        if (this.quantityDecreaseBtn) {
            const currentQty = this.quantityInput ? parseInt(this.quantityInput.value) || this.minQuantity : this.minQuantity;
            // Can decrease if there's available stock and quantity is greater than min
            const canDecrease = availableStock >= this.minQuantity && currentQty > this.minQuantity;

            if (canDecrease) {
                this.quantityDecreaseBtn.removeAttribute('disabled');
                this.quantityDecreaseBtn.removeAttribute('aria-disabled');
            } else {
                this.quantityDecreaseBtn.setAttribute('disabled', 'disabled');
                this.quantityDecreaseBtn.setAttribute('aria-disabled', 'true');
            }
        }

        // Update quantity increase button
        if (this.quantityIncreaseBtn) {
            const currentQty = this.quantityInput ? parseInt(this.quantityInput.value) || this.minQuantity : this.minQuantity;
            // Can increase if there's available stock and current quantity is less than available stock
            const canIncrease = availableStock >= this.minQuantity && currentQty < availableStock;

            if (canIncrease) {
                this.quantityIncreaseBtn.removeAttribute('disabled');
                this.quantityIncreaseBtn.removeAttribute('aria-disabled');
            } else {
                this.quantityIncreaseBtn.setAttribute('disabled', 'disabled');
                this.quantityIncreaseBtn.setAttribute('aria-disabled', 'true');
            }
        }

        // Update quantity display
        if (this.quantityDisplay && this.quantityInput) {
            this.quantityDisplay.textContent = this.quantityInput.value;
        }

        const isOutOfStock = !inStock || availableStock < this.minQuantity;

        // Beside price: show out-of-stock or in-stock (nothing else)
        if (this.stockStatus) {
            this.stockStatus.querySelector('[data-stock-status-in]')?.classList.toggle('hidden', isOutOfStock);
            this.stockStatus.querySelector('[data-stock-status-out]')?.classList.toggle('hidden', !isOutOfStock);
        }

        // Low-stock hurry section — only when stock is 5 or less
        if (this.stockDisplay) {
            const stockIn = this.stockDisplay.querySelector('[data-stock-in]');
            const showLowStock = this.showStockOnStore && !isOutOfStock && availableStock <= 5;

            this.stockDisplay.classList.toggle('hidden', !showLowStock);
            this.stockDisplay.classList.toggle('flex', showLowStock);
            this.stockDisplay.classList.toggle('shrink-0', showLowStock);

            if (showLowStock) {
                stockIn?.classList.remove('hidden');
                if (stockIn) this.applyStockInUI(stockIn, availableStock);
            } else {
                stockIn?.classList.add('hidden');
            }
        }
        
        // Update add to cart button
        // Use availableStock instead of inStock to account for cart quantities
        if (this.addToCartBtn) {
            if (availableStock >= this.minQuantity) {
                // Enable add to cart button only if there's available stock
                this.addToCartBtn.removeAttribute('disabled');
                this.addToCartBtn.removeAttribute('aria-disabled');
                this.addToCartBtn.removeAttribute('data-stock-disabled');
                this.addToCartBtn.classList.remove('bg-gray-300', 'text-gray-600', 'cursor-not-allowed', 'bg-primary', 'text-white', 'hover:opacity-90', 'hover:bg-primary/80');
                // Add to Cart is border-only (no primary fill)
                this.addToCartBtn.classList.add('border', 'border-[#9F9F9F]', 'bg-transparent', 'text-black', 'hover:border-[#7a7a7a]', 'cursor-pointer');
                
                // Update button content - only update text, icon is kept in HTML template
                const defaultContent = this.addToCartBtn.querySelector('[data-add-to-cart-default]');
                if (defaultContent) {
                    const isMobileBtn = this.addToCartBtn.closest('.lg\\:hidden') !== null;
                    // Only update the text span, preserve existing icon from template
                    const textSpan = defaultContent.querySelector('span');
                    if (textSpan) {
                        textSpan.textContent = 'Add to Cart';
                        if (isMobileBtn) {
                            textSpan.className = 'truncate';
                        } else {
                            textSpan.className = '';
                        }
                    }
                }
            } else {
                // Disable add to cart button when out of stock (including when all stock is in cart)
                this.addToCartBtn.setAttribute('disabled', 'disabled');
                this.addToCartBtn.setAttribute('aria-disabled', 'true');
                this.addToCartBtn.setAttribute('data-stock-disabled', 'true');
                this.addToCartBtn.classList.remove('bg-primary', 'text-white', 'hover:opacity-90', 'hover:bg-primary/80', 'cursor-pointer', 'border', 'border-gray-800', 'border-[#9F9F9F]', 'bg-transparent', 'text-black', 'hover:border-gray-900', 'hover:border-[#7a7a7a]');
                this.addToCartBtn.classList.add('bg-gray-300', 'text-gray-600', 'cursor-not-allowed');
                
                // Update button content
                const defaultContent = this.addToCartBtn.querySelector('[data-add-to-cart-default]');
                if (defaultContent) {
                    const isMobileBtn = this.addToCartBtn.closest('.lg\\:hidden') !== null;
                    const unavailableLabel = this.isDigital ? 'Product unavailable' : 'Out of Stock';
                    if (isMobileBtn) {
                        defaultContent.innerHTML = `<i class="fas fa-times"></i><span class="truncate">${unavailableLabel}</span>`;
                    } else {
                        defaultContent.innerHTML = `<i class="fas fa-times"></i><span>${unavailableLabel}</span>`;
                    }
                }
            }
        }
    }

    private handleAddToCartClick(event: Event): void {
        // Skip if this is a programmatic click after customization
        const target = event.target as HTMLElement;
        if (target && (target as any).__skipCustomisationCheck) {
            return;
        }

        // Track which add-to-cart button the user actually clicked (mobile vs desktop)
        this.activeAddToCartBtn = event.currentTarget as HTMLElement;

        // Read per-button customisation configuration
        if (this.activeAddToCartBtn) {
            const isCustomisableAttr = this.activeAddToCartBtn.hasAttribute('data-requires-customisation');
            const requiredAttr = this.activeAddToCartBtn.getAttribute('data-customisation-required');
            
            // Handle escaped quotes - sometimes the attribute value comes as "\"true\"" instead of "true"
            let cleanedAttr = requiredAttr;
            if (cleanedAttr) {
                // Remove escaped quotes (both \" and ")
                cleanedAttr = cleanedAttr.replace(/^["']|["']$/g, '').replace(/\\"/g, '').trim();
            }
            
            // Apply precedence rule: if both flags are true, treat as mandatory
            // isCustomisable controls whether customization flow is enabled
            // customisationRequired controls whether it's mandatory (only meaningful when isCustomisable is true)
            const isCustomisable = isCustomisableAttr;
            const customisationRequiredFromAttr = cleanedAttr !== null && cleanedAttr.toLowerCase() === 'true';
            
            // Only treat as required if both isCustomisable is true AND customisationRequired attribute is "true"
            // This ensures we respect the precedence: both flags must be true for mandatory customization
            this.customisationRequired = isCustomisable && customisationRequiredFromAttr;
            
            const labelFromAttr = this.activeAddToCartBtn.getAttribute('data-customisation-label');
            if (labelFromAttr && labelFromAttr.trim()) {
                this.customisationLabel = labelFromAttr.trim();
            } else {
                this.customisationLabel = 'Customization Details';
            }

            // If the modal already has a richer label (server-rendered), keep it
            const modalLabel = this.customisationLabelEl?.textContent?.trim();
            if (modalLabel && modalLabel.length > this.customisationLabel.length && modalLabel !== 'Customization Details') {
                this.customisationLabel = modalLabel;
            }
        }

        // Hard stop if button is disabled (eg: out of stock)
        if (
            (this.activeAddToCartBtn && (
                this.activeAddToCartBtn.hasAttribute('disabled') ||
                this.activeAddToCartBtn.getAttribute('aria-disabled') === 'true' ||
                this.activeAddToCartBtn.getAttribute('data-stock-disabled') === 'true' ||
                ((this.activeAddToCartBtn as any).disabled === true)
            ))
        ) {
            event.preventDefault();
            event.stopImmediatePropagation();
            return;
        }
        
        // If customization is enabled (isCustomisable) or required (customisationRequired), show modal
        // Precedence: if customisationRequired is true, treat as mandatory
        if (this.requiresCustomisation) {
            event.preventDefault();
            // Ensure CartManager (bubble listeners) never sees this click
            event.stopPropagation();
            event.stopImmediatePropagation();
            this.showCustomisationModal();
        }
        // Otherwise, let CartManager handle it normally
    }

    private showCustomisationModal(): void {
        if (!this.customisationModal) return;
        
        // Re-read customisationRequired from the active button to ensure we have the latest value
        // The attribute is set to "true" or "false" as strings, so we need to check for exact match
        if (this.activeAddToCartBtn) {
            const requiredAttr = this.activeAddToCartBtn.getAttribute('data-customisation-required');
            
            // Handle escaped quotes - sometimes the attribute value comes as "\"true\"" instead of "true"
            // Remove escaped quotes and whitespace, then check if it equals "true"
            let cleanedAttr = requiredAttr;
            if (cleanedAttr) {
                // Remove escaped quotes (both \" and ")
                cleanedAttr = cleanedAttr.replace(/^["']|["']$/g, '').replace(/\\"/g, '').trim();
            }
            
            // Check if attribute exists and equals "true" (case-insensitive, trimmed, quotes removed)
            // The HTML template sets this to "true" or "false" as strings
            // If attribute is "false", null, or doesn't exist, treat as optional
            const isRequiredFromAttr = cleanedAttr !== null && cleanedAttr.toLowerCase() === 'true';
            
            // Also verify that isCustomisable is true (we should only be here if customization is enabled)
            const isCustomisable = this.activeAddToCartBtn.hasAttribute('data-requires-customisation');
            
            // Only treat as required if both isCustomisable is true AND customisationRequired attribute is "true"
            // This ensures we respect the precedence: both flags must be true for mandatory customization
            this.customisationRequired = isCustomisable && isRequiredFromAttr;
        }
        
        // Clear previous customization text
        if (this.customisationTextarea) {
            this.customisationTextarea.value = '';
        }
        if (this.customisationInput) {
            this.customisationInput.value = '';
        }

        // Setup modal UI based on whether customisation is required vs optional
        if (this.customisationLabelEl) {
            this.customisationLabelEl.textContent = this.customisationLabel;
        }
        if (this.customisationDesc) {
            this.customisationDesc.textContent = this.customisationRequired
                ? 'Please provide customization details for this product (required).'
                : 'Please provide any customization details for this product (optional).';
        }
        if (this.customisationRequiredIndicator) {
            if (this.customisationRequired) {
                this.customisationRequiredIndicator.classList.remove('hidden');
            } else {
                this.customisationRequiredIndicator.classList.add('hidden');
            }
        }
        
        // Show/hide Skip and Cancel buttons based on whether customisation is required
        // Precedence rule: if customisationRequired is true, show Cancel button (mandatory)
        // - If required: hide Skip button, show Cancel button (user must enter text or cancel)
        // - If optional (isCustomisable but not required): show Skip button, hide Cancel button (user can skip)
        if (this.skipCustomisationBtn) {
            if (this.customisationRequired) {
                // Hide skip button when required (mandatory customization)
                (this.skipCustomisationBtn as HTMLElement).style.setProperty('display', 'none', 'important');
                this.skipCustomisationBtn.classList.add('hidden');
                this.skipCustomisationBtn.setAttribute('hidden', 'hidden');
                this.skipCustomisationBtn.setAttribute('aria-hidden', 'true');
            } else {
                // Show skip button when optional (isCustomisable but not required)
                (this.skipCustomisationBtn as HTMLElement).style.removeProperty('display');
                this.skipCustomisationBtn.classList.remove('hidden');
                this.skipCustomisationBtn.removeAttribute('hidden');
                this.skipCustomisationBtn.setAttribute('aria-hidden', 'false');
            }
        }

        if (this.cancelCustomisationBtn) {
            if (this.customisationRequired) {
                // Show cancel button when required (mandatory customization)
                (this.cancelCustomisationBtn as HTMLElement).style.removeProperty('display');
                this.cancelCustomisationBtn.classList.remove('hidden');
                this.cancelCustomisationBtn.removeAttribute('hidden');
                this.cancelCustomisationBtn.setAttribute('aria-hidden', 'false');
            } else {
                // Hide cancel button when optional (skip button is shown instead)
                (this.cancelCustomisationBtn as HTMLElement).style.setProperty('display', 'none', 'important');
                this.cancelCustomisationBtn.classList.add('hidden');
                this.cancelCustomisationBtn.setAttribute('hidden', 'hidden');
                this.cancelCustomisationBtn.setAttribute('aria-hidden', 'true');
            }
        }

        // Validation semantics + initial button state
        // Precedence: if customisationRequired is true, make field required
        if (this.customisationTextarea) {
            if (this.customisationRequired) {
                // Mandatory: field is required, user must enter text
                this.customisationTextarea.setAttribute('required', 'true');
                this.customisationTextarea.setAttribute('aria-required', 'true');
            } else {
                // Optional: field is not required, user can skip
                this.customisationTextarea.removeAttribute('required');
                this.customisationTextarea.setAttribute('aria-required', 'false');
            }
            this.customisationTextarea.setAttribute('aria-invalid', 'false');
        }
        this.updateCustomisationConfirmState();
        this.setCustomisationError(null);
        
        // Show modal
        this.customisationModal.classList.remove('hidden');
        document.body.style.overflow = 'hidden'; // Prevent background scrolling
        
        // Focus textarea
        if (this.customisationTextarea) {
            setTimeout(() => {
                this.customisationTextarea?.focus();
            }, 100);
        }
    }

    private hideCustomisationModal(): void {
        if (!this.customisationModal) return;
        
        this.customisationModal.classList.add('hidden');
        document.body.style.overflow = ''; // Restore scrolling
        this.setCustomisationError(null);
    }

    private updateCustomisationConfirmState(): void {
        if (!this.confirmCustomisationBtn) return;

        const confirmBtn = this.confirmCustomisationBtn as HTMLButtonElement;
        const text = (this.customisationTextarea?.value || '').trim();

        // Enable Continue button logic:
        // Disable button when there's no text, regardless of whether customization is required or optional
        // - If required: only enable when text is entered (mandatory)
        // - If optional: only enable when text is entered (user must enter text to continue, or use Skip)
        const shouldDisable = !text;

        if (shouldDisable) {
            // Disable button and apply dark disabled styling
            confirmBtn.setAttribute('disabled', 'true');
            confirmBtn.setAttribute('aria-disabled', 'true');
            confirmBtn.classList.add('cursor-not-allowed');
            // Remove hover effects and primary colors, add dark disabled colors
            confirmBtn.classList.remove('bg-primary', 'hover:bg-primary/80', 'hover:opacity-90', 'hover:bg-primary-dark');
            confirmBtn.classList.add('bg-gray-600', 'text-gray-300');
        } else {
            // Enable button and restore primary styling
            confirmBtn.removeAttribute('disabled');
            confirmBtn.removeAttribute('aria-disabled');
            confirmBtn.classList.remove('cursor-not-allowed', 'bg-gray-600', 'text-gray-300');
            // Restore primary colors based on template (default or premium)
            confirmBtn.classList.add('bg-primary', 'text-white');
            // Add appropriate hover class based on template
            if (confirmBtn.classList.contains('uppercase')) {
                // Premium template
                confirmBtn.classList.add('hover:bg-primary-dark');
            } else {
                // Default template
                confirmBtn.classList.add('hover:bg-primary/80');
            }
        }
    }

    private setCustomisationError(message: string | null): void {
        if (!this.customisationError) return;
        if (message && message.trim()) {
            this.customisationError.textContent = message;
            this.customisationError.classList.remove('hidden');
            if (this.customisationTextarea) {
                this.customisationTextarea.setAttribute('aria-invalid', 'true');
            }
        } else {
            this.customisationError.classList.add('hidden');
            if (this.customisationTextarea) {
                this.customisationTextarea.setAttribute('aria-invalid', 'false');
            }
        }
    }

    private handleSkipCustomisation(): void {
        // Only allow skip when customisation is NOT required
        // Precedence: if customisationRequired is true, skip is not allowed
        if (this.customisationRequired) return;

        const btnToClick = this.activeAddToCartBtn || this.addToCartBtn;

        // Never proceed if add-to-cart is disabled (eg: out of stock)
        if (
            btnToClick && (
                btnToClick.hasAttribute('disabled') ||
                btnToClick.getAttribute('aria-disabled') === 'true' ||
                btnToClick.getAttribute('data-stock-disabled') === 'true' ||
                ((btnToClick as any).disabled === true)
            )
        ) {
            this.hideCustomisationModal();
            return;
        }

        // Clear customization input
        if (this.customisationInput) {
            this.customisationInput.value = '';
        }
        this.hideCustomisationModal();

        // Trigger add to cart without customization
        setTimeout(() => {
            if (btnToClick) {
                (btnToClick as any).__skipCustomisationCheck = true;
                const clickEvent = new MouseEvent('click', {
                    bubbles: true,
                    cancelable: true,
                    view: window
                });
                btnToClick.dispatchEvent(clickEvent);
                setTimeout(() => {
                    delete (btnToClick as any).__skipCustomisationCheck;
                }, 100);
            }
        }, 150);
    }

    private handleConfirmCustomisation(): void {
        if (!this.customisationTextarea || !this.customisationInput) return;

        const btnToClick = this.activeAddToCartBtn || this.addToCartBtn;

        // Never proceed if add-to-cart is disabled (eg: out of stock)
        if (
            btnToClick && (
                btnToClick.hasAttribute('disabled') ||
                btnToClick.getAttribute('aria-disabled') === 'true' ||
                btnToClick.getAttribute('data-stock-disabled') === 'true' ||
                ((btnToClick as any).disabled === true)
            )
        ) {
            this.hideCustomisationModal();
            return;
        }
        
        // Get customization text
        const customisationText = this.customisationTextarea.value.trim();

        // Enforce validation: Continue button requires text to be entered
        // Show error if user clicks Continue without entering text (regardless of required/optional)
        if (!customisationText) {
            if (this.customisationRequired) {
                // Required: show mandatory error message
                this.setCustomisationError('Please enter customization details to continue.');
            } else {
                // Optional: show hint that they can enter text or use Skip
                this.setCustomisationError('Please enter customization details or click Skip to continue.');
            }
            try {
                this.customisationTextarea.focus();
            } catch (e) {}
            this.updateCustomisationConfirmState();
            return;
        }
        
        // Store in hidden input for CartManager to read (even if empty, for optional case)
        this.customisationInput.value = customisationText;
        
        // Hide modal
        this.hideCustomisationModal();
        
        // Trigger the actual add to cart by programmatically clicking the button
        // Use a small delay to ensure the modal is fully hidden
        setTimeout(() => {
            if (btnToClick) {
                // Mark the button to skip our interceptor
                (btnToClick as any).__skipCustomisationCheck = true;
                
                // Create a new click event that will be handled by CartManager
                // The customization text is already in the hidden input
                const clickEvent = new MouseEvent('click', {
                    bubbles: true,
                    cancelable: true,
                    view: window
                });
                
                btnToClick.dispatchEvent(clickEvent);
                
                // Clean up after a short delay
                setTimeout(() => {
                    delete (btnToClick as any).__skipCustomisationCheck;
                }, 100);
            }
        }, 150);
    }

    // Public method to get current selection state (useful for add to cart)
    public getSelectionState(): {
        productId: string | null;
        productSlug: string | null;
        quantity: number;
        optionSlug: string | null;
        optionTitleKey: string | null;
        color: string | null;
        size: string | null;
    } {
        return {
            productId: this.productId,
            productSlug: this.productSlug,
            quantity: this.quantity,
            optionSlug: this.selectedOptionSlug,
            optionTitleKey: this.optionTitleKey,
            color: this.selectedColor,
            size: this.selectedSize
        };
    }
}

// Initialize product details functionality
export function initProductDetails(): void {
    new ProductDetailsManager();
}
