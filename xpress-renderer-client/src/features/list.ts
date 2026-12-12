// Products Listing API endpoint
const PRODUCTS_API = '/store/products/listing';

// Products Listing Manager
export class ProductsListingManager {
    private listingContainer: HTMLElement | null = null;
    private productsGrid: HTMLElement | null = null;
    private productCardTemplate: HTMLTemplateElement | null = null;
    private productListItemTemplate: HTMLTemplateElement | null = null;
    private brandCheckboxTemplate: HTMLTemplateElement | null = null;
    
    private products: any[] = [];
    private currentPage: number = 1;
    private hasMore: boolean = true;
    private loading: boolean = false;
    private loadingMore: boolean = false;
    private siteId: string | null = null;
    
    // Filters
    private sortBy: string | null = 'createdAt';
    private sortOrder: 'asc' | 'desc' = 'desc';
    private viewMode: 'grid' | 'list' = 'grid';
    private minPrice: number | undefined;
    private maxPrice: number | undefined;
    private selectedBrands: string[] = [];
    private inStockOnly: boolean = false;
    private newOnly: boolean = false;
    
    // URL parameters
    private keyword: string | undefined;
    private category: string | undefined;
    private collection: string | undefined;
    
    // Filters data
    private availableBrands: string[] = [];
    
    // Infinite scroll
    private loadMoreObserver: IntersectionObserver | null = null;
    private loadMoreElement: HTMLElement | null = null;
    private autoApplyTimer: number | null = null;

    constructor() {
        this.init();
    }

    private init(): void {
        // Check if we're on the products listing page
        this.listingContainer = document.querySelector('[data-products-listing]');
        if (!this.listingContainer) {
            return; // Not on products listing page
        }

        // Get templates
        this.productCardTemplate = document.getElementById('productCardTemplate') as HTMLTemplateElement;
        this.productListItemTemplate = document.getElementById('productListItemTemplate') as HTMLTemplateElement;
        this.brandCheckboxTemplate = document.getElementById('brandCheckboxTemplate') as HTMLTemplateElement;
        this.productsGrid = document.querySelector('[data-products-grid]');

        // Parse URL parameters
        this.parseURLParameters();

        // Attach event listeners
        this.attachEventListeners();

        // Setup infinite scroll
        this.setupInfiniteScroll();

        // Load initial products
        this.loadProducts(1, true);
    }

    private parseURLParameters(): void {
        const urlParams = new URLSearchParams(window.location.search);
        // Support both 'q' and 'keyword' for search query
        this.keyword = urlParams.get('q') || urlParams.get('keyword') || undefined;
        this.category = urlParams.get('category') || undefined;
        this.collection = urlParams.get('collection') || undefined;

        this.sortBy = 'createdAt';
        this.sortOrder = 'desc';

        this.syncSortSelect();
        
        // Update page title based on parameters
        this.updatePageHeader();
    }

    private syncSortSelect(): void {
        const value = this.sortBy ? `${this.sortBy}-${this.sortOrder}` : '';
        this.listingContainer?.querySelectorAll<HTMLSelectElement>('[data-sort-select]').forEach((el) => {
            el.value = value;
        });
    }

    private updatePageHeader(): void {
        // Only update if title/subtitle are in regular header (not banner)
        // Banner titles are set server-side and shouldn't be overridden
        const pageHeader = this.listingContainer?.querySelector('[data-page-header]');
        // Check if banner exists by looking for background-image style or banner div
        const hasBanner = pageHeader?.querySelector('[style*="background-image"]') !== null;
        
        if (hasBanner) {
            // Don't update banner titles - they're set server-side with correct category/collection names
            return;
        }
        
        const pageTitle = this.listingContainer?.querySelector('[data-page-title]') as HTMLElement;
        const pageSubtitle = this.listingContainer?.querySelector('[data-page-subtitle]') as HTMLElement;
        const resultsCount = this.listingContainer?.querySelector('[data-results-count]') as HTMLElement;

        if (this.keyword) {
            if (pageTitle) pageTitle.textContent = `Search results for "${this.keyword}"`;
            if (pageSubtitle) pageSubtitle.textContent = '';
        } else if (this.category || this.collection) {
            // Category and collection titles are already set server-side with the correct names
            // The server-side template uses category?.title or collection?.title which are the actual names
            // Don't override them - they're already correct and should be displayed as-is
            // The server renders the proper title from the database, not the slug
            return;
        } else {
            if (pageTitle) pageTitle.textContent = 'All Products';
            if (pageSubtitle) pageSubtitle.textContent = '';
        }
    }

    private attachEventListeners(): void {
        // Sort dropdowns (desktop + mobile)
        const sortSelects = this.listingContainer?.querySelectorAll<HTMLSelectElement>('[data-sort-select]');
        sortSelects?.forEach((sortSelect) => {
            sortSelect.addEventListener('change', (e) => {
                const value = (e.target as HTMLSelectElement).value;
                const [sortBy, sortOrder] = value.split('-');
                this.sortBy = sortBy || 'createdAt';
                this.sortOrder = (sortOrder as 'asc' | 'desc') || 'desc';

                this.syncSortSelect();
                sortSelects.forEach((select) => {
                    select.setAttribute('data-loading', 'true');
                    select.setAttribute('disabled', 'true');
                });

                this.loadProducts(1, true).finally(() => {
                    sortSelects.forEach((select) => {
                        select.removeAttribute('data-loading');
                        select.removeAttribute('disabled');
                    });
                });
            });
        });

        // View mode toggle
        const viewGridBtn = this.listingContainer?.querySelector('[data-view-grid]');
        const viewListBtn = this.listingContainer?.querySelector('[data-view-list]');
        
        if (viewGridBtn) {
            viewGridBtn.addEventListener('click', () => {
                this.setViewMode('grid');
            });
        }
        
        if (viewListBtn) {
            viewListBtn.addEventListener('click', () => {
                this.setViewMode('list');
            });
        }

        // Filter inputs (desktop and mobile)
        const minPriceInput = this.listingContainer?.querySelector('[data-filter-min-price]') as HTMLInputElement;
        const maxPriceInput = this.listingContainer?.querySelector('[data-filter-max-price]') as HTMLInputElement;
        const minPriceInputMobile = this.listingContainer?.querySelector('[data-filter-min-price-mobile]') as HTMLInputElement;
        const maxPriceInputMobile = this.listingContainer?.querySelector('[data-filter-max-price-mobile]') as HTMLInputElement;
        const inStockCheckbox = this.listingContainer?.querySelector('[data-filter-in-stock]') as HTMLInputElement;
        const newCheckbox = this.listingContainer?.querySelector('[data-filter-new]') as HTMLInputElement;
        const inStockCheckboxMobile = this.listingContainer?.querySelector('[data-filter-in-stock-mobile]') as HTMLInputElement;
        const newCheckboxMobile = this.listingContainer?.querySelector('[data-filter-new-mobile]') as HTMLInputElement;
        
        // Sync mobile and desktop filter inputs (two-way)
        const syncDesktopToMobile = () => {
            if (minPriceInput && minPriceInputMobile) minPriceInputMobile.value = minPriceInput.value;
            if (maxPriceInput && maxPriceInputMobile) maxPriceInputMobile.value = maxPriceInput.value;
            if (inStockCheckbox && inStockCheckboxMobile) inStockCheckboxMobile.checked = inStockCheckbox.checked;
            if (newCheckbox && newCheckboxMobile) newCheckboxMobile.checked = newCheckbox.checked;
        };
        const syncMobileToDesktop = () => {
            if (minPriceInput && minPriceInputMobile) minPriceInput.value = minPriceInputMobile.value;
            if (maxPriceInput && maxPriceInputMobile) maxPriceInput.value = maxPriceInputMobile.value;
            if (inStockCheckbox && inStockCheckboxMobile) inStockCheckbox.checked = inStockCheckboxMobile.checked;
            if (newCheckbox && newCheckboxMobile) newCheckbox.checked = newCheckboxMobile.checked;
        };
        
        if (minPriceInput) minPriceInput.addEventListener('input', syncDesktopToMobile);
        if (maxPriceInput) maxPriceInput.addEventListener('input', syncDesktopToMobile);
        if (inStockCheckbox) inStockCheckbox.addEventListener('change', syncDesktopToMobile);
        if (newCheckbox) newCheckbox.addEventListener('change', syncDesktopToMobile);

        if (minPriceInputMobile) minPriceInputMobile.addEventListener('input', syncMobileToDesktop);
        if (maxPriceInputMobile) maxPriceInputMobile.addEventListener('input', syncMobileToDesktop);
        if (inStockCheckboxMobile) inStockCheckboxMobile.addEventListener('change', syncMobileToDesktop);
        if (newCheckboxMobile) newCheckboxMobile.addEventListener('change', syncMobileToDesktop);

        // Apply filters function
        const applyFilters = async (opts?: { button?: HTMLElement; closeMobile?: boolean }) => {
            const button = opts?.button;
            // Get values from desktop or mobile inputs
            const minPrice = minPriceInput?.value || minPriceInputMobile?.value || '';
            const maxPrice = maxPriceInput?.value || maxPriceInputMobile?.value || '';
            const inStock = inStockCheckbox?.checked || inStockCheckboxMobile?.checked || false;
            const isNew = newCheckbox?.checked || newCheckboxMobile?.checked || false;
            
            this.minPrice = minPrice ? parseFloat(minPrice) : undefined;
            this.maxPrice = maxPrice ? parseFloat(maxPrice) : undefined;
            this.inStockOnly = inStock;
            this.newOnly = isNew;
            // Brand selection is maintained as state and synced between desktop/mobile checkboxes.
            // Do NOT re-derive it from DOM here because there are duplicate brand checkboxes (desktop + mobile).
            this.selectedBrands = Array.from(new Set(this.selectedBrands)).filter(Boolean);
            
            if (button) {
                button.setAttribute('data-loading', 'true');
                button.setAttribute('disabled', 'true');
            }
            
            try {
                await this.loadProducts(1, true);
            } finally {
                if (button) {
                    button.removeAttribute('data-loading');
                    button.removeAttribute('disabled');
                }
            }

            if (opts?.closeMobile !== false) {
                this.hideMobileFilters();
            }
        };

        // Auto-apply filters (v2 behavior: updates listing as user changes filters)
        const scheduleAutoApply = () => {
            if (this.autoApplyTimer) {
                window.clearTimeout(this.autoApplyTimer);
            }
            this.autoApplyTimer = window.setTimeout(() => {
                applyFilters({ closeMobile: false });
            }, 250);
        };
        
        // Apply filters button (desktop)
        const applyFiltersBtn = this.listingContainer?.querySelector('[data-apply-filters]') as HTMLElement;
        if (applyFiltersBtn) {
            applyFiltersBtn.addEventListener('click', () => {
                applyFilters({ button: applyFiltersBtn, closeMobile: false });
            });
        }
        
        // Apply filters button (mobile)
        const applyFiltersBtnMobile = this.listingContainer?.querySelector('[data-apply-filters-mobile]') as HTMLElement;
        if (applyFiltersBtnMobile) {
            applyFiltersBtnMobile.addEventListener('click', () => {
                applyFilters({ button: applyFiltersBtnMobile, closeMobile: true });
            });
        }

        // If template doesn't provide Apply buttons, auto-apply on changes.
        // Desktop filters auto-apply, mobile filters use Apply/Clear buttons.
        const autoApplyTargets: Array<HTMLInputElement | null> = [
            minPriceInput,
            maxPriceInput,
            inStockCheckbox,
            newCheckbox
        ];
        autoApplyTargets.forEach((el) => {
            if (!el) return;
            const evt = el.type === 'checkbox' ? 'change' : 'input';
            el.addEventListener(evt, scheduleAutoApply);
        });

        // Brand checkbox changes (these are rendered dynamically)
        this.listingContainer?.addEventListener('change', (e) => {
            const target = e.target as HTMLElement | null;
            if (!target) return;
            if (target instanceof HTMLInputElement && target.hasAttribute('data-brand-checkbox')) {
                const brand = target.value;
                const checked = target.checked;

                // Sync the same brand checkbox across desktop + mobile lists
                const allBrandCheckboxes = this.listingContainer?.querySelectorAll('[data-brand-checkbox]') as NodeListOf<HTMLInputElement>;
                if (allBrandCheckboxes) {
                    allBrandCheckboxes.forEach((cb) => {
                        if (cb.value === brand && cb.checked !== checked) {
                            cb.checked = checked;
                        }
                    });
                }

                // Update selectedBrands as the single source of truth
                if (checked) {
                    if (!this.selectedBrands.includes(brand)) this.selectedBrands.push(brand);
                } else {
                    this.selectedBrands = this.selectedBrands.filter((b) => b !== brand);
                }

                scheduleAutoApply();
            }
        });

        // Clear filters function
        const clearFilters = () => {
            this.minPrice = undefined;
            this.maxPrice = undefined;
            this.inStockOnly = false;
            this.newOnly = false;
            this.selectedBrands = [];
            
            if (minPriceInput) minPriceInput.value = '';
            if (maxPriceInput) maxPriceInput.value = '';
            if (minPriceInputMobile) minPriceInputMobile.value = '';
            if (maxPriceInputMobile) maxPriceInputMobile.value = '';
            if (inStockCheckbox) inStockCheckbox.checked = false;
            if (newCheckbox) newCheckbox.checked = false;
            if (inStockCheckboxMobile) inStockCheckboxMobile.checked = false;
            if (newCheckboxMobile) newCheckboxMobile.checked = false;
            
            // Uncheck all brand checkboxes
            const allBrandCheckboxes = this.listingContainer?.querySelectorAll('[data-brand-checkbox]') as NodeListOf<HTMLInputElement>;
            allBrandCheckboxes.forEach(cb => cb.checked = false);
            
            this.loadProducts(1, true);
        };
        
        // Clear filters buttons
        const clearFiltersBtn = this.listingContainer?.querySelector('[data-clear-filters]');
        const clearFiltersBtnMobile = this.listingContainer?.querySelector('[data-clear-filters-mobile]');
        
        if (clearFiltersBtn) {
            clearFiltersBtn.addEventListener('click', clearFilters);
        }
        if (clearFiltersBtnMobile) {
            clearFiltersBtnMobile.addEventListener('click', clearFilters);
        }

        // Toggle filters (mobile)
        const toggleFiltersBtn = this.listingContainer?.querySelector('[data-toggle-filters]');
        const closeFiltersBtn = this.listingContainer?.querySelector('[data-close-filters]');
        const mobileFilters = this.listingContainer?.querySelector('[data-mobile-filters]') as HTMLElement;
        
        if (toggleFiltersBtn) {
            toggleFiltersBtn.addEventListener('click', () => {
                if (mobileFilters) {
                    mobileFilters.classList.remove('hidden');
                    // Sync filter values when opening
                    syncDesktopToMobile();
                }
            });
        }
        
        if (closeFiltersBtn) {
            closeFiltersBtn.addEventListener('click', () => {
                this.hideMobileFilters();
            });
        }

        // Retry loading
        const retryBtn = this.listingContainer?.querySelector('[data-retry-loading]');
        if (retryBtn) {
            retryBtn.addEventListener('click', () => {
                this.loadProducts(1, true);
            });
        }
    }

    private hideMobileFilters(): void {
        const mobileFilters = this.listingContainer?.querySelector('[data-mobile-filters]') as HTMLElement;
        if (mobileFilters) {
            mobileFilters.classList.add('hidden');
        }
    }

    private setViewMode(mode: 'grid' | 'list'): void {
        this.viewMode = mode;
        
        const viewGridBtn = this.listingContainer?.querySelector('[data-view-grid]');
        const viewListBtn = this.listingContainer?.querySelector('[data-view-list]');
        const productsGrid = this.productsGrid;
        
        if (mode === 'grid') {
            if (viewGridBtn) {
                viewGridBtn.classList.add('bg-black', 'text-white');
                viewGridBtn.classList.remove('bg-white', 'text-gray-600');
            }
            if (viewListBtn) {
                viewListBtn.classList.remove('bg-black', 'text-white');
                viewListBtn.classList.add('bg-white', 'text-gray-600');
            }
            if (productsGrid) {
                productsGrid.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6';
            }
        } else {
            if (viewGridBtn) {
                viewGridBtn.classList.remove('bg-black', 'text-white');
                viewGridBtn.classList.add('bg-white', 'text-gray-600');
            }
            if (viewListBtn) {
                viewListBtn.classList.add('bg-black', 'text-white');
                viewListBtn.classList.remove('bg-white', 'text-gray-600');
            }
            if (productsGrid) {
                productsGrid.className = 'space-y-4';
            }
        }
        
        // Re-render products with new view mode
        this.renderProducts();
    }

    private async loadProducts(page: number = 1, reset: boolean = true): Promise<void> {
        if (this.loading) return;

        try {
            this.loading = true;
            if (reset) {
                this.currentPage = 1;
                this.products = [];
                this.showLoading();
            } else {
                this.loadingMore = true;
                this.showLoadMoreLoading();
            }

            // Build query parameters
            const params = new URLSearchParams();
            // Use 'q' parameter for search query (matches URL format)
            if (this.keyword) params.set('q', this.keyword);
            if (this.category) params.set('category', this.category);
            if (this.collection) params.set('collection', this.collection);
            params.set('page', page.toString());
            params.set('limit', '12');
            if (this.sortBy) {
                params.set('sortBy', this.sortBy);
                params.set('sortOrder', this.sortOrder);
            }
            if (this.minPrice) params.set('minPrice', this.minPrice.toString());
            if (this.maxPrice) params.set('maxPrice', this.maxPrice.toString());
            if (this.selectedBrands.length > 0) params.set('brands', this.selectedBrands.join(','));
            if (this.inStockOnly) params.set('inStock', 'true');
            if (this.newOnly) params.set('isNew', 'true');

            const response = await fetch(`${PRODUCTS_API}?${params.toString()}`);
            if (!response.ok) {
                throw new Error('Failed to fetch products');
            }

            const data = await response.json();

            if (reset) {
                this.products = data.products;
            } else {
                this.products = [...this.products, ...data.products];
            }
            this.currentPage = page;

            // Extract siteId from first product if available
            if (data.products && data.products.length > 0 && data.products[0].siteId) {
                this.siteId = data.products[0].siteId;
            }

            this.hasMore = data.pagination.hasNext;
            this.availableBrands = data.filters.brands || [];

            // Update UI
            this.updateProductsCount();
            this.renderProducts();
            this.renderBrands();
            this.hideLoading();
            this.hideError();
            
            if (!reset) {
                this.hideLoadMoreLoading();
            }
            if (this.hasMore) {
                this.showLoadMore();
            } else {
                this.hideLoadMore();
            }

            if (this.products.length === 0) {
                this.showEmpty();
            } else {
                this.hideEmpty();
            }

            if (!this.hasMore && this.products.length > 0) {
                this.showEndOfResults();
            } else {
                this.hideEndOfResults();
            }

        } catch (error) {
            console.error('Error loading products:', error);
            this.hideLoading();
            this.showError('Failed to load products. Please try again.');
        } finally {
            this.loading = false;
            this.loadingMore = false;
        }
    }

    private renderProducts(): void {
        if (!this.productsGrid || (!this.productCardTemplate && !this.productListItemTemplate)) {
            return;
        }

        // Clear existing products
        this.productsGrid.innerHTML = '';

        const template = this.viewMode === 'grid' ? this.productCardTemplate : this.productListItemTemplate;
        if (!template) return;

        this.products.forEach((product) => {
            const productElement = template.content.cloneNode(true) as DocumentFragment;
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

            // Set product link
            if (productLink && product.slug) {
                productLink.href = `/products/${product.slug}`;
            }

            // Set product images - render up to 2 images (matching featured-products)
            // Prefer enriched imageUrls (with fitMode) from repository; fall back to legacy images IDs
            const siteId = (product as any).siteId || this.siteId;

            if (productImageContainer) {
                // Clear any existing images
                productImageContainer.innerHTML = '';
            }

            const rawImageUrls = Array.isArray((product as any).imageUrls)
                ? (product as any).imageUrls
                : [];

            let imagesForRender: { url: string; fitMode?: string }[] = [];

            if (rawImageUrls.length > 0) {
                imagesForRender = rawImageUrls
                    .map((img: any) => {
                        if (!img) return null;
                        if (typeof img === 'string') {
                            return { url: img, fitMode: 'cover' };
                        }
                        if (typeof img.url === 'string') {
                            return { url: img.url, fitMode: img.fitMode || 'cover' };
                        }
                        return null;
                    })
                    .filter(Boolean) as { url: string; fitMode?: string }[];
            } else if (product.images && product.images.length > 0 && siteId) {
                // Legacy path: build URLs from image IDs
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

                    // First image visible, others hidden to the right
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

            // Set product name
            if (productName) {
                productName.textContent = product.name || 'Product';
            }

            // Set product brand
            if (productBrand) {
                productBrand.textContent = product.brand || '';
                if (!product.brand) {
                    productBrand.classList.add('hidden');
                }
            }

            // Set product price with rupee symbol
            const price = parseFloat(product.price) || 0;
            const hideProductPrice = (product as any).hideProductPrice;

            productPriceRow?.classList.toggle('hidden', hideProductPrice);

            if (!hideProductPrice) {
                if (productPrice) {
                    // Format price with Indian number formatting
                    const formattedPrice = price.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
                    productPrice.textContent = formattedPrice;
                }

                // Set original price if exists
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

            // Handle SOLD OUT indicator (centered overlay like featured-products)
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

            // Add badges - all badges together with flex-wrap
            if (productBadges) {
                // Check if product is on sale
                const isOnSale = product.isOnSale === true;
                
                // Sale badge should follow explicit sale flag, not only discount math.
                if (isOnSale && product.inStock) {
                    const badge = document.createElement('span');
                    badge.className = 'bg-red-500 text-white text-[9px] lg:text-xs font-ibm-plex-sans font-semibold uppercase px-1 lg:px-2 py-1 ';
                    badge.textContent = 'SALE';
                    productBadges.appendChild(badge);
                } else if (product.inStock && product.originalPrice && parseFloat(product.originalPrice) > price) {
                    // Fallback: show discount percentage when not explicitly marked as sale.
                    const originalPrice = parseFloat(product.originalPrice);
                    const discountPercent = Math.round(((originalPrice - price) / originalPrice) * 100);
                    const badge = document.createElement('span');
                    badge.className = 'bg-red-600 text-white text-[9px] lg:text-xs font-ibm-plex-sans font-semibold uppercase px-1 lg:px-2 py-1 ';
                    badge.textContent = `${discountPercent}% OFF`;
                    productBadges.appendChild(badge);
                }
                // NEW badge
                if (product.isNew && product.inStock) {
                    const badge = document.createElement('span');
                    badge.className = 'bg-[#daff0f] text-[#2c2c2c] text-[9px] lg:text-xs font-ibm-plex-sans font-semibold uppercase px-1 lg:px-2 py-1 ';
                    badge.textContent = 'NEW!';
                    productBadges.appendChild(badge);
                }
                // Digital badge — product type, shown even when unavailable
                if (product.isDigital === true) {
                    const badge = document.createElement('span');
                    badge.className = 'bg-[#2563EB] text-white text-[9px] lg:text-xs font-ibm-plex-sans font-semibold uppercase px-1 lg:px-2 py-1 ';
                    badge.textContent = 'DIGITAL';
                    productBadges.appendChild(badge);
                }
                // Customisable badge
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

            this.productsGrid.appendChild(productElement);
        });
    }

    private renderBrands(): void {
        if (!this.brandCheckboxTemplate) return;

        const brandsList = this.listingContainer?.querySelector('[data-brands-list]');
        const brandsListMobile = this.listingContainer?.querySelector('[data-brands-list-mobile]');
        const sectionDesktop = brandsList?.closest('[data-brands-filter-section]') as HTMLElement | null;
        const sectionMobile = brandsListMobile?.closest('[data-brands-filter-section]') as HTMLElement | null;

        const setBrandsSectionVisible = (visible: boolean) => {
            if (sectionDesktop) {
                if (visible) sectionDesktop.classList.remove('hidden');
                else sectionDesktop.classList.add('hidden');
            }
            if (sectionMobile) {
                if (visible) sectionMobile.classList.remove('hidden');
                else sectionMobile.classList.add('hidden');
            }
        };

        if (this.availableBrands.length === 0) {
            if (brandsList) brandsList.innerHTML = '';
            if (brandsListMobile) brandsListMobile.innerHTML = '';
            setBrandsSectionVisible(false);
            return;
        }

        setBrandsSectionVisible(true);

        const renderToContainer = (container: Element | null) => {
            if (!container) return;

            container.innerHTML = '';

            this.availableBrands.forEach((brand) => {
                const brandElement = this.brandCheckboxTemplate!.content.cloneNode(true) as DocumentFragment;
                const checkbox = brandElement.querySelector('[data-brand-checkbox]') as HTMLInputElement;
                const brandName = brandElement.querySelector('[data-brand-name]');

                if (checkbox) {
                    checkbox.value = brand;
                    checkbox.checked = this.selectedBrands.includes(brand);
                }
                if (brandName) {
                    brandName.textContent = brand;
                }

                container.appendChild(brandElement);
            });
        };

        renderToContainer(brandsList);
        renderToContainer(brandsListMobile);
    }

    private getCategoryOrCollectionTitle(): string | null {
        if (!this.category && !this.collection) {
            return null;
        }
        const pageTitle = this.listingContainer
            ?.querySelector('[data-page-title]')
            ?.textContent
            ?.trim();
        return pageTitle || null;
    }

    private getShowingAllProductsText(): string {
        const scopeTitle = this.getCategoryOrCollectionTitle();
        if (scopeTitle) {
            return `Showing all products on ${scopeTitle}`;
        }
        return 'Showing all products';
    }

    private updateProductsCount(): void {
        const text = this.getShowingAllProductsText();
        const countElements = this.listingContainer?.querySelectorAll('[data-products-count]');
        if (countElements) {
            countElements.forEach((element) => {
                element.textContent = text;
                element.setAttribute('title', text);
                element.classList.remove('hidden');
            });
        }
    }

    private setupInfiniteScroll(): void {
        this.loadMoreElement = this.listingContainer?.querySelector('[data-load-more]') as HTMLElement;
        if (!this.loadMoreElement) return;

        this.loadMoreObserver = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting && this.hasMore && !this.loading && !this.loadingMore) {
                    this.loadProducts(this.currentPage + 1, false);
                }
            },
            { threshold: 0.1 }
        );

        this.loadMoreObserver.observe(this.loadMoreElement);
    }

    private showLoading(): void {
        const loadingState = this.listingContainer?.querySelector('[data-loading-state]') as HTMLElement;
        if (loadingState) {
            loadingState.classList.remove('hidden');
            loadingState.setAttribute('data-loading', 'true');
        }
        if (this.listingContainer) {
            this.listingContainer.setAttribute('data-loading', 'true');
        }
        const countEls = this.listingContainer?.querySelectorAll('[data-products-count]');
        countEls?.forEach((el) => el.classList.add('hidden'));
        this.hideError();
        this.hideEmpty();
        this.hideLoadMore();
        this.hideEndOfResults();
    }

    private hideLoading(): void {
        const loadingState = this.listingContainer?.querySelector('[data-loading-state]') as HTMLElement;
        if (loadingState) {
            loadingState.classList.add('hidden');
            loadingState.removeAttribute('data-loading');
        }
        if (this.listingContainer) {
            this.listingContainer.removeAttribute('data-loading');
        }
    }

    private showError(message: string): void {
        const errorState = this.listingContainer?.querySelector('[data-error-state]') as HTMLElement;
        const errorMessage = this.listingContainer?.querySelector('[data-error-message]');
        if (errorState) errorState.classList.remove('hidden');
        if (errorMessage) errorMessage.textContent = message;
        this.hideLoading();
        this.hideEmpty();
        this.hideLoadMore();
        this.hideEndOfResults();
    }

    private hideError(): void {
        const errorState = this.listingContainer?.querySelector('[data-error-state]') as HTMLElement;
        if (errorState) errorState.classList.add('hidden');
    }

    private showEmpty(): void {
        const emptyState = this.listingContainer?.querySelector('[data-empty-state]') as HTMLElement;
        const emptyMessage = this.listingContainer?.querySelector('[data-empty-message]');
        if (emptyState) emptyState.classList.remove('hidden');
        
        let message = 'No products available';
        if (this.keyword) {
            message = `No results for "${this.keyword}"`;
        } else if (this.category) {
            message = 'No products in this category';
        } else if (this.collection) {
            message = 'No products in this collection';
        }
        
        if (emptyMessage) emptyMessage.textContent = message;
        this.hideLoading();
        this.hideError();
        this.hideLoadMore();
        this.hideEndOfResults();
    }

    private hideEmpty(): void {
        const emptyState = this.listingContainer?.querySelector('[data-empty-state]') as HTMLElement;
        if (emptyState) emptyState.classList.add('hidden');
    }

    private showLoadMoreLoading(): void {
        const loadMore = this.listingContainer?.querySelector('[data-load-more]') as HTMLElement;
        const loadMoreLoading = this.listingContainer?.querySelector('[data-load-more-loading]') as HTMLElement;
        const loadMoreHint = this.listingContainer?.querySelector('[data-load-more-hint]') as HTMLElement;
        if (loadMore) {
            loadMore.classList.remove('hidden');
            loadMore.setAttribute('data-loading', 'true');
        }
        if (loadMoreLoading) loadMoreLoading.classList.remove('hidden');
        if (loadMoreHint) loadMoreHint.classList.add('hidden');
    }

    private hideLoadMoreLoading(): void {
        const loadMore = this.listingContainer?.querySelector('[data-load-more]') as HTMLElement;
        const loadMoreLoading = this.listingContainer?.querySelector('[data-load-more-loading]') as HTMLElement;
        const loadMoreHint = this.listingContainer?.querySelector('[data-load-more-hint]') as HTMLElement;
        if (loadMore) {
            loadMore.removeAttribute('data-loading');
        }
        if (loadMoreLoading) loadMoreLoading.classList.add('hidden');
        if (loadMoreHint) loadMoreHint.classList.remove('hidden');
    }

    private showLoadMore(): void {
        const loadMore = this.listingContainer?.querySelector('[data-load-more]') as HTMLElement;
        if (loadMore) loadMore.classList.remove('hidden');
    }

    private hideLoadMore(): void {
        const loadMore = this.listingContainer?.querySelector('[data-load-more]') as HTMLElement;
        if (loadMore) loadMore.classList.add('hidden');
    }

    private showEndOfResults(): void {
        const endOfResults = this.listingContainer?.querySelector('[data-end-of-results]') as HTMLElement;
        const totalProductsText = this.listingContainer?.querySelector('[data-total-products-text]') as HTMLElement | null;
        if (endOfResults) endOfResults.classList.remove('hidden');
        if (totalProductsText) {
            const text = this.getShowingAllProductsText();
            totalProductsText.textContent = text;
            totalProductsText.setAttribute('title', text);
        }
    }

    private hideEndOfResults(): void {
        const endOfResults = this.listingContainer?.querySelector('[data-end-of-results]') as HTMLElement;
        if (endOfResults) endOfResults.classList.add('hidden');
    }
}

// Initialize products listing functionality
export function initProductsListing(): void {
    new ProductsListingManager();
}
