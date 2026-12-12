// Track Order Modal Manager
export class TrackOrderManager {
    private modal: HTMLElement | null;
    private backdrop: HTMLElement | null;
    private openButtons: NodeListOf<HTMLElement>;
    private closeButtons: NodeListOf<HTMLElement>;
    private cancelButton: HTMLElement | null;
    private trackButton: HTMLElement | null;
    private orderIdInput: HTMLInputElement | null;
    private emailInput: HTMLInputElement | null;
    private phoneInput: HTMLInputElement | null;
    private emailSection: HTMLElement | null;
    private phoneSection: HTMLElement | null;
    private toggleButtons: NodeListOf<HTMLElement>;
    private form: HTMLFormElement | null;
    private errorContainer: HTMLElement | null;
    private currentMode: 'email' | 'phone' = 'email';

    constructor() {
        this.init();
    }

    private init(): void {
        // Find modal elements
        this.modal = document.getElementById('trackOrderModal');
        this.backdrop = document.getElementById('trackOrderBackdrop');
        this.openButtons = document.querySelectorAll('[data-track-order-open]');
        this.closeButtons = document.querySelectorAll('[data-track-order-close]');
        this.cancelButton = document.querySelector('[data-track-order-cancel]');
        this.trackButton = document.querySelector('[data-track-order-submit]');
        this.orderIdInput = document.querySelector('[data-track-order-id]');
        this.emailInput = document.querySelector('[data-track-order-email]');
        this.phoneInput = document.querySelector('[data-track-order-phone]');
        this.emailSection = document.querySelector('[data-track-order-email-section]');
        this.phoneSection = document.querySelector('[data-track-order-phone-section]');
        this.toggleButtons = document.querySelectorAll('[data-track-order-toggle]');
        this.form = document.querySelector('[data-track-order-form]');
        this.errorContainer = document.getElementById('trackOrderError');

        // Attach event listeners
        this.openButtons.forEach(button => {
            button.addEventListener('click', (e) => {
                e.preventDefault();
                this.openModal();
            });
        });

        this.closeButtons.forEach(button => {
            button.addEventListener('click', () => {
                this.closeModal();
            });
        });

        if (this.cancelButton) {
            this.cancelButton.addEventListener('click', () => {
                this.closeModal();
            });
        }

        if (this.backdrop) {
            this.backdrop.addEventListener('click', () => {
                this.closeModal();
            });
        }

        // Handle toggle buttons
        this.toggleButtons.forEach(button => {
            button.addEventListener('click', () => {
                const mode = button.getAttribute('data-track-order-toggle') as 'email' | 'phone';
                if (mode) {
                    this.switchMode(mode);
                }
            });
        });

        if (this.form) {
            this.form.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleTrackOrder();
            });
        }

        // Clear errors when user types
        if (this.orderIdInput) {
            this.orderIdInput.addEventListener('input', () => {
                this.clearErrors();
            });
        }

        if (this.emailInput) {
            this.emailInput.addEventListener('input', () => {
                this.clearErrors();
            });
        }

        if (this.phoneInput) {
            this.phoneInput.addEventListener('input', () => {
                this.clearErrors();
            });
        }

        // Close on Escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.modal && !this.modal.classList.contains('hidden')) {
                this.closeModal();
            }
        });

        // Initialize with email mode
        this.switchMode('email');

        // Open modal if ?modal=track-order is in the URL
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.get('modal') === 'track-order') {
            this.openModal();
        }
    }

    private switchMode(mode: 'email' | 'phone'): void {
        this.currentMode = mode;

        // Update toggle buttons
        this.toggleButtons.forEach(button => {
            const buttonMode = button.getAttribute('data-track-order-toggle');
            if (buttonMode === mode) {
                button.setAttribute('data-active', 'true');
                button.removeAttribute('data-inactive');
            } else {
                button.removeAttribute('data-active');
                button.setAttribute('data-inactive', 'true');
            }
        });

        // Show/hide sections
        if (mode === 'email') {
            if (this.emailSection) {
                this.emailSection.classList.remove('hidden');
            }
            if (this.phoneSection) {
                this.phoneSection.classList.add('hidden');
            }
            // Clear phone input when switching to email
            if (this.phoneInput) {
                this.phoneInput.value = '';
            }
        } else {
            if (this.emailSection) {
                this.emailSection.classList.add('hidden');
            }
            if (this.phoneSection) {
                this.phoneSection.classList.remove('hidden');
            }
            // Clear email input when switching to phone
            if (this.emailInput) {
                this.emailInput.value = '';
            }
        }

        // Clear errors when switching modes
        this.clearErrors();
    }

    private openModal(): void {
        if (this.modal && this.backdrop) {
            this.modal.classList.remove('hidden');
            this.backdrop.classList.remove('hidden');
            document.body.style.overflow = 'hidden';
            
            // Reset to email mode
            this.switchMode('email');
            
            // Focus on first input
            setTimeout(() => {
                if (this.orderIdInput) {
                    this.orderIdInput.focus();
                }
            }, 100);
        }
    }

    private closeModal(): void {
        if (this.modal && this.backdrop) {
            this.modal.classList.add('hidden');
            this.backdrop.classList.add('hidden');
            document.body.style.overflow = '';
            
            // Reset form
            if (this.form) {
                this.form.reset();
            }

            // Clean up URL if it was opened via query param
            const params = new URLSearchParams(window.location.search);
            if (params.get('modal') === 'track-order') {
                params.delete('modal');
                const newSearch = params.toString();
                const newUrl = window.location.pathname + (newSearch ? `?${newSearch}` : '');
                window.history.replaceState(null, '', newUrl);
            }
        }
    }

    private async handleTrackOrder(): Promise<void> {
        if (!this.orderIdInput || !this.modal) return;

        const orderId = this.orderIdInput.value.trim();
        let siteId = this.modal.getAttribute('data-site-id');

        // Try to get siteId from other sources if not found
        if (!siteId || siteId === '') {
            // Try to get from a meta tag or other data attribute
            const siteIdMeta = document.querySelector('meta[name="site-id"]');
            if (siteIdMeta) {
                siteId = siteIdMeta.getAttribute('content') || '';
            }
        }

        // Clear any previous errors
        this.clearErrors();

        // Basic validation
        if (!orderId) {
            this.showErrorMessage('Please enter your order ID');
            return;
        }

        // Validate based on current mode
        let email: string | null = null;
        let phone: string | null = null;

        if (this.currentMode === 'email') {
            if (!this.emailInput) {
                this.showErrorMessage('Email input not found');
                return;
            }
            email = this.emailInput.value.trim();
            
            if (!email) {
                this.showErrorMessage('Please enter your email address');
                return;
            }

            // Email validation
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(email)) {
                this.showErrorMessage('Please enter a valid email address');
                return;
            }
        } else {
            if (!this.phoneInput) {
                this.showErrorMessage('Phone input not found');
                return;
            }
            phone = this.phoneInput.value.trim();
            
            if (!phone) {
                this.showErrorMessage('Please enter your phone number');
                return;
            }

            // Phone validation - accept 10 digits without country code
            // Remove all non-digit characters
            const cleanedPhone = phone.replace(/[\s\+\-\(\)]/g, '');
            // Remove country code if present (91, +91, etc.)
            const phoneWithoutCountryCode = cleanedPhone.replace(/^91/, '');
            // Validate: should be 10 digits after removing country code
            if (!/^\d{10}$/.test(phoneWithoutCountryCode)) {
                this.showErrorMessage('Please enter a valid 10-digit phone number');
                return;
            }
        }

        if (!siteId || siteId === '') {
            console.error('Track Order: siteId is missing', {
                modal: this.modal,
                dataAttribute: this.modal?.getAttribute('data-site-id'),
                orderId,
                email,
                phone
            });
            this.showErrorMessage('Unable to track order. Please refresh the page.');
            return;
        }

        // Set loading state
        let originalText = 'Track Order';
        if (this.trackButton) {
            const button = this.trackButton as HTMLButtonElement;
            originalText = button.textContent || 'Track Order';
            button.disabled = true;
            button.textContent = 'Tracking...';
            button.setAttribute('data-loading', 'true');
        }

        try {
            // Build API URL with appropriate parameter
            let apiUrl = `/api/public/orders/trackorder?siteId=${encodeURIComponent(siteId)}&orderId=${encodeURIComponent(orderId)}`;
            
            if (email) {
                apiUrl += `&email=${encodeURIComponent(email)}`;
            } else if (phone) {
                apiUrl += `&phone=${encodeURIComponent(phone)}`;
            }

            const response = await fetch(apiUrl);

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({ error: 'Failed to track order' }));
                const errorMessage = errorData.error || `Failed to track order. Please check your order ID and ${this.currentMode === 'email' ? 'email' : 'phone number'}.`;
                this.showErrorMessage(errorMessage);
                
                if (this.trackButton) {
                    const button = this.trackButton as HTMLButtonElement;
                    button.disabled = false;
                    button.textContent = originalText;
                    button.removeAttribute('data-loading');
                }
                return;
            }

            const result = await response.json();
            const trackedOrder = result.order;

            if (trackedOrder && trackedOrder._id) {
                // Navigate to orders page with orderId
                const orderIdString = typeof trackedOrder._id === 'string' ? trackedOrder._id : String(trackedOrder._id);
                window.location.href = `/orders/${orderIdString}`;
            } else {
                throw new Error('Order data is missing. Please try again.');
            }
        } catch (error) {
            console.error('Error tracking order:', error);
            const errorMessage = error instanceof Error ? error.message : `Failed to track order. Please check your order ID and ${this.currentMode === 'email' ? 'email' : 'phone number'}.`;
            this.showErrorMessage(errorMessage);
            
            if (this.trackButton) {
                const button = this.trackButton as HTMLButtonElement;
                button.disabled = false;
                button.textContent = 'Track Order';
                button.removeAttribute('data-loading');
            }
        }
    }

    private showErrorMessage(message: string): void {
        if (this.errorContainer) {
            const errorText = this.errorContainer.querySelector('p');
            if (errorText) {
                errorText.textContent = message;
            }
            this.errorContainer.classList.remove('hidden');
            
            // Scroll to error
            this.errorContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }

    private showError(input: HTMLInputElement, message: string): void {
        input.classList.add('border-red-500');
        input.classList.remove('border-gray-200');
        
        // Remove existing error message
        const existingError = input.parentElement?.querySelector('.error-message');
        if (existingError) {
            existingError.remove();
        }

        // Add error message
        const errorDiv = document.createElement('div');
        errorDiv.className = 'error-message text-red-500 text-xs mt-1';
        errorDiv.textContent = message;
        input.parentElement?.appendChild(errorDiv);
    }

    private clearErrors(): void {
        if (this.orderIdInput) {
            this.orderIdInput.classList.remove('border-red-500');
            this.orderIdInput.classList.add('border-gray-200');
        }
        if (this.emailInput) {
            this.emailInput.classList.remove('border-red-500');
            this.emailInput.classList.add('border-gray-200');
        }
        if (this.phoneInput) {
            this.phoneInput.classList.remove('border-red-500');
            this.phoneInput.classList.add('border-gray-200');
        }

        // Hide error container
        if (this.errorContainer) {
            this.errorContainer.classList.add('hidden');
        }

        // Remove all error messages
        document.querySelectorAll('.error-message').forEach(error => {
            error.remove();
        });
    }
}

// Initialize track order functionality
export function initTrackOrder(): void {
    new TrackOrderManager();
}
