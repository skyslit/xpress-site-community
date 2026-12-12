import { getCurrencySymbol } from './currency';

// Type definitions
export interface Product {
    _id: string;
    name: string;
    slug: string;
    price: number;
    originalPrice?: number;
    images: string[];
    imageUrls?: string[]; // Full URLs enriched by repository
    description: string;
    brand?: string;
    productCode?: string;
    rating?: number;
    reviews?: number;
    hideProductPrice?: boolean;
}

// Default search configuration - hardcoded to simplify for template developers
const DEFAULT_CONFIG = {
    debounce: 300,
    minLength: 2,
    maxResults: 6,
    searchUrl: '/store/search',
    productUrl: '/store/product/details?p='
};


// Search functionality - Pure logic, no UI code
export class SearchManager {
    private container: HTMLElement;
    private config = DEFAULT_CONFIG;
    private input: HTMLInputElement | null;
    private resultsContainer: HTMLElement | null;
    private searchTimeout: ReturnType<typeof setTimeout> | null = null;
    private resultTemplate: HTMLTemplateElement | null;
    private emptyTemplate: HTMLTemplateElement | null;
    private viewAllTemplate: HTMLTemplateElement | null;
    private abortController: AbortController | null = null;

    constructor(container: HTMLElement) {
        this.container = container;
        this.input = container.querySelector<HTMLInputElement>('[data-search-input]');
        this.resultsContainer = container.querySelector<HTMLElement>('[data-search-results]');
        
        // Get templates
        this.resultTemplate = document.getElementById('searchResultTemplate') as HTMLTemplateElement | null;
        this.emptyTemplate = document.getElementById('searchEmptyTemplate') as HTMLTemplateElement | null;
        this.viewAllTemplate = document.getElementById('searchViewAllTemplate') as HTMLTemplateElement | null;
        
        this.init();
    }
    
    private init(): void {
        if (!this.input || !this.resultsContainer) return;
        
        // Input event with debounce
        this.input.addEventListener('input', (e: Event) => {
            const target = e.target as HTMLInputElement;
            const query = target.value.trim();
            
            // Clear results and hide loading if query is too short
            if (query.length < this.config.minLength) {
                if (this.searchTimeout) {
                    clearTimeout(this.searchTimeout);
                }
                this.hideResults();
                this.hideLoading();
                return;
            }
            
            if (this.searchTimeout) {
                clearTimeout(this.searchTimeout);
            }
            this.searchTimeout = setTimeout(() => {
                this.handleSearch(query);
            }, this.config.debounce);
        });
        
        // Focus event
        this.input.addEventListener('focus', () => {
            if (this.input && this.input.value.trim().length >= this.config.minLength) {
                this.handleSearch(this.input.value.trim());
            }
        });
        
        // Close on outside click
        document.addEventListener('click', (e: MouseEvent) => {
            if (e.target instanceof Node && !this.container.contains(e.target)) {
                this.hideResults();
            }
        });
    }
    
    private async searchProducts(query: string): Promise<Product[]> {
        if (!query || query.length < this.config.minLength) {
            return [];
        }

        // Cancel any pending requests
        if (this.abortController) {
            this.abortController.abort();
        }
        this.abortController = new AbortController();

        try {
            const url = new URL(this.config.searchUrl, window.location.origin);
            url.searchParams.set('q', query);
            url.searchParams.set('limit', this.config.maxResults.toString());

            const response = await fetch(url.toString(), {
                signal: this.abortController.signal
            });

            if (!response.ok) {
                throw new Error(`Search failed: ${response.statusText}`);
            }

            const data = await response.json();
            return data.products || [];
        } catch (error: any) {
            // Ignore abort errors
            if (error.name === 'AbortError') {
                return [];
            }
            console.error('Error searching products:', error);
            return [];
        }
    }
    
    private async handleSearch(query: string): Promise<void> {
        if (!query || query.length < this.config.minLength) {
            this.hideLoading();
            this.hideResults();
            return;
        }
        
        // Show loading state
        this.showLoading();
        
        const results = await this.searchProducts(query);
        
        // Hide loading state before rendering results
        this.hideLoading();
        
        this.renderResults(results, query);

        try {
            if (globalThis.__integrationMeta.meta_pixel === true) {
                // @ts-ignore
                if (typeof fbq === 'function') {
                    // @ts-ignore
                    fbq('track', 'Search');
                    if (globalThis?.debugMode === true) {
                        console.log('Search tracked');
                    }
                }
            }
        } catch (e) {
            console.error(e);
        }
    }
    
    private renderResults(results: Product[], query: string): void {
        if (!this.resultsContainer) return;
        
        // Clear previous results
        this.resultsContainer.innerHTML = '';
        
        if (results.length === 0) {
            this.renderEmpty();
        } else {
            results.forEach(product => {
                this.renderResult(product, query);
            });
            this.renderViewAll(query);
        }
        
        this.showResults();
    }
    
    private renderResult(product: Product, query: string): void {
        if (!this.resultTemplate || !this.resultsContainer) return;
        
        const clone = this.resultTemplate.content.cloneNode(true) as DocumentFragment;
        
        // Set link
        const link = clone.querySelector<HTMLAnchorElement>('[data-search-result-link]');
        if (link) {
            link.href = `${this.config.productUrl}${product.slug}`;
        }
        
        // Set image (fallback to icon)
        const image = clone.querySelector<HTMLImageElement>('[data-search-result-image]');
        const icon = clone.querySelector<HTMLElement>('[data-search-result-icon]');
        // Use imageUrls (full URLs) first, fallback to images (IDs) if imageUrls not available
        const firstImage = (product.imageUrls && product.imageUrls.length > 0) 
            ? product.imageUrls[0] 
            : (product.images && product.images.length > 0 ? product.images[0] : '');

        // Reset visibility for cloned nodes
        if (icon) icon.classList.remove('hidden');
        if (image) image.classList.add('hidden');

        if (image && firstImage) {
            // @ts-ignore
            image.src = firstImage?.url;
            image.alt = product.name || 'Product image';
            image.classList.remove('hidden');
            if (icon) icon.classList.add('hidden');

            // If image fails to load, fallback to icon
            image.onerror = () => {
                image.classList.add('hidden');
                if (icon) icon.classList.remove('hidden');
            };
        }
        
        // Set name with highlighting
        const name = clone.querySelector<HTMLElement>('[data-search-result-name]');
        if (name) {
            name.innerHTML = this.highlightMatch(product.name, query);
        }
        
        // Set rating
        const rating = clone.querySelector<HTMLElement>('[data-search-result-rating]');
        if (rating) {
            const ratingValue = product.rating || 0;
            rating.innerHTML = this.renderStars(ratingValue);
        }
        
        const ratingText = clone.querySelector<HTMLElement>('[data-search-result-rating-text]');
        if (ratingText) {
            const ratingValue = product.rating || 0;
            ratingText.textContent = `(${ratingValue})`;
        }
        
        // Set price
        const price = clone.querySelector<HTMLElement>('[data-search-result-price]');
        const originalPrice = clone.querySelector<HTMLElement>('[data-search-result-original-price]');
        const priceRow = clone.querySelector<HTMLElement>('[data-search-result-price-row]');
        const hideProductPrice = product.hideProductPrice;

        priceRow?.classList.toggle('hidden', !!hideProductPrice);

        if (!hideProductPrice) {
            if (price) {
                price.textContent = `${getCurrencySymbol()}${this.formatPrice(product.price)}`;
            }

            // Set original price if exists
            if (originalPrice) {
                if (product.originalPrice) {
                    originalPrice.textContent = `${getCurrencySymbol()}${this.formatPrice(product.originalPrice)}`;
                    originalPrice.classList.remove('hidden');
                } else {
                    originalPrice.classList.add('hidden');
                }
            }
        }
        
        this.resultsContainer.appendChild(clone);
    }
    
    private renderEmpty(): void {
        if (!this.emptyTemplate || !this.resultsContainer) return;
        
        const clone = this.emptyTemplate.content.cloneNode(true);
        this.resultsContainer.appendChild(clone);
    }
    
    private renderViewAll(query: string): void {
        if (!this.viewAllTemplate || !this.resultsContainer) return;
        
        const clone = this.viewAllTemplate.content.cloneNode(true) as DocumentFragment;
        const link = clone.querySelector<HTMLAnchorElement>('[data-search-view-all-link]');
        if (link) {
            // Use /products?q= for view all results (products listing page)
            link.href = `/products?q=${encodeURIComponent(query)}`;
        }
        this.resultsContainer.appendChild(clone);
    }
    
    private showResults(): void {
        if (this.resultsContainer) {
            this.resultsContainer.classList.remove('hidden');
        }
    }
    
    private hideResults(): void {
        if (this.resultsContainer) {
            this.resultsContainer.classList.add('hidden');
        }
    }
    
    private showLoading(): void {
        // Show loading for mobile search
        const mobileLoading = document.getElementById('mobileSearchLoading');
        if (mobileLoading) {
            mobileLoading.classList.remove('hidden');
        }
        
        // Show loading for desktop search (if exists)
        // Need to search in the results container's parent or the container itself
        const desktopLoading = document.querySelector('[data-search-loading]');
        if (desktopLoading) {
            (desktopLoading as HTMLElement).classList.remove('hidden');
        }
    }
    
    private hideLoading(): void {
        // Hide loading for mobile search
        const mobileLoading = document.getElementById('mobileSearchLoading');
        if (mobileLoading) {
            mobileLoading.classList.add('hidden');
        }
        
        // Hide loading for desktop search (if exists)
        const desktopLoading = document.querySelector('[data-search-loading]');
        if (desktopLoading) {
            (desktopLoading as HTMLElement).classList.add('hidden');
        }
    }
    
    // Utility functions
    private formatPrice(amount: number): string {
        const value = Number(amount);
        return (Number.isFinite(value) ? value : 0).toLocaleString('en-IN', {
            maximumFractionDigits: 2,
            minimumFractionDigits: 2,
        });
    }

    private highlightMatch(text: string, query: string): string {
        if (!query) return text;
        // Escape special regex characters
        const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`(${escapedQuery})`, 'gi');
        return text.replace(regex, '<mark class="bg-yellow-200">$1</mark>');
    }
    
    private renderStars(rating: number): string {
        const fullStars = Math.floor(rating);
        const hasHalfStar = rating % 1 !== 0;
        let stars = '';
        
        for (let i = 0; i < fullStars; i++) {
            stars += '<i class="fas fa-star"></i>';
        }
        if (hasHalfStar) {
            stars += '<i class="fas fa-star-half-alt"></i>';
        }
        const emptyStars = 5 - Math.ceil(rating);
        for (let i = 0; i < emptyStars; i++) {
            stars += '<i class="far fa-star"></i>';
        }
        return stars;
    }
    
}

// Initialize search functionality
export function initSearch(): void {
    // Find all search containers by looking for elements that contain both input and results
    const searchInputs = document.querySelectorAll<HTMLInputElement>('[data-search-input]');
    
    // Group inputs by their container to avoid duplicate initialization
    const processedContainers = new Set<HTMLElement>();
    
    searchInputs.forEach(input => {
        // Find the parent container that has both the input and results container
        let container = input.parentElement;
        while (container) {
            const hasResults = container.querySelector('[data-search-results]');
            if (hasResults) {
                break;
            }
            container = container.parentElement;
        }
        
        if (container && !processedContainers.has(container)) {
            processedContainers.add(container);
            try {
                new SearchManager(container);
            } catch (e) {
                console.error('Error initializing search:', e);
            }
        }
    });
}

// Toggle mobile search
export function toggleMobileSearch(): void {
    const mobileSearch = document.getElementById('mobileSearch');
    if (mobileSearch) {
        mobileSearch.classList.toggle('hidden');
        if (!mobileSearch.classList.contains('hidden')) {
            const mobileSearchInput = document.getElementById('mobileSearchInput') as HTMLInputElement | null;
            if (mobileSearchInput) {
                setTimeout(() => mobileSearchInput.focus(), 100);
            }
        }
    }
}
