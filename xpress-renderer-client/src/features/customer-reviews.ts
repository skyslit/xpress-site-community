const REVIEWS_API = '/store/reviews';
const REVIEWS_OTP_API = `${REVIEWS_API}/get-otp`;
const REVIEWS_MANAGE_API = `${REVIEWS_API}/manage`;
const STAR_PATH = 'M12 2.25 14.63 8.79 21.75 9.14 16.19 13.59 17.82 20.61 12 17.02 6.18 20.61 7.81 13.59 2.25 9.14 9.37 8.79 12 2.25Z';
const MAX_SUBMIT_IMAGES = 3;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']);

const EXTENSION_TO_MIME: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    gif: 'image/gif',
};

function resolveReviewImageMime(file: File): string | null {
    const type = file.type.toLowerCase();
    if (ALLOWED_IMAGE_TYPES.has(type)) {
        return type === 'image/jpg' ? 'image/jpeg' : type;
    }

    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext && EXTENSION_TO_MIME[ext]) {
        return EXTENSION_TO_MIME[ext];
    }

    // Android Chrome often returns empty type for gallery photos picked via accept="image/*"
    if (!type && file.size > 0) {
        return 'image/jpeg';
    }

    return null;
}

function collectValidReviewImages(
    files: File[],
    maxCount: number,
): { validFiles: File[]; invalidCount: number } {
    const validFiles: File[] = [];
    let invalidCount = 0;

    for (const file of files) {
        const mime = resolveReviewImageMime(file);
        if (!mime) {
            invalidCount += 1;
            continue;
        }

        const normalized = file.type === mime
            ? file
            : new File([file], file.name || 'review-image.jpg', { type: mime, lastModified: file.lastModified });
        validFiles.push(normalized);

        if (validFiles.length >= maxCount) {
            break;
        }
    }

    return { validFiles, invalidCount };
}

type ReviewFilter = 'all' | '1' | '2' | '3' | '4' | '5';
type SubmitStep = 1 | 2 | 3 | 'success';
type ManageStep = 1 | 2 | 3;

interface SubmitReviewDraft {
    fullName: string;
    rating: number;
    title: string;
    review: string;
    email: string;
    otp: string;
}

interface SubmitReviewImageEntry {
    file: File;
    previewUrl: string;
}

interface ProductReview {
    rating: number;
    title: string;
    review: string;
    fullName: string;
    createdAt?: string;
    media?: Array<{ path?: string }>;
}

interface ReviewsApiResponse {
    reviews: ProductReview[];
    pagination: {
        currentPage: number;
        totalPages: number;
        totalCount: number;
        hasNext: boolean;
        hasPrev: boolean;
    };
}

interface ReviewOtpApiResponse {
    token?: string;
    message?: string;
    error?: string;
}

interface ReviewSubmitApiResponse {
    error?: string;
}

interface ManagedSubmissionPhoto {
    id: string;
    path: string;
    url: string;
}

interface ManagedSubmission {
    id: string;
    productId: string;
    productName: string;
    fullName: string;
    rating: number;
    title: string;
    review: string;
    createdAt: string;
    photos: ManagedSubmissionPhoto[];
}

interface ManagedReviewApiItem {
    id: string;
    productId: string;
    productName: string;
    fullName: string;
    rating: number;
    title: string;
    review: string;
    createdAt?: string;
    media?: Array<{ path?: string }>;
}

interface ManagedReviewsListApiResponse {
    reviews: ManagedReviewApiItem[];
    error?: string;
}

interface ManagedReviewMutationApiResponse {
    review?: ManagedReviewApiItem;
    error?: string;
}

interface ManagedReviewDeleteApiResponse {
    success?: boolean;
    error?: string;
}

export class CustomerReviewsManager {
    private section: HTMLElement | null = null;
    private list: HTMLElement | null = null;
    private filtersContainer: HTMLElement | null = null;
    private loadMoreBtn: HTMLElement | null = null;
    private loadingEl: HTMLElement | null = null;
    private emptyEl: HTMLElement | null = null;
    private loadMoreWrap: HTMLElement | null = null;
    private itemTemplate: HTMLTemplateElement | null = null;
    private mediaItemTemplate: HTMLTemplateElement | null = null;

    private submitModal: HTMLElement | null = null;
    private submitBackdrop: HTMLElement | null = null;
    private submitNameInput: HTMLInputElement | null = null;
    private submitTitleInput: HTMLInputElement | null = null;
    private submitReviewInput: HTMLTextAreaElement | null = null;
    private submitEmailInput: HTMLInputElement | null = null;
    private submitEmailPreview: HTMLElement | null = null;
    private submitRatingLabel: HTMLElement | null = null;
    private submitRatingButtons: NodeListOf<HTMLButtonElement> | null = null;
    private submitOtpInputs: NodeListOf<HTMLInputElement> | null = null;
    private submitStepPanels: NodeListOf<HTMLElement> | null = null;
    private submitStepDots: NodeListOf<HTMLElement> | null = null;
    private submitStepLabel: HTMLElement | null = null;
    private submitModalTitle: HTMLElement | null = null;
    private submitImageInput: HTMLInputElement | null = null;
    private submitImageUploadBtn: HTMLButtonElement | null = null;
    private submitImageList: HTMLElement | null = null;
    private submitImageCount: HTMLElement | null = null;
    private submitImagePreviewTemplate: HTMLTemplateElement | null = null;
    private submitStepTwoNextBtn: HTMLButtonElement | null = null;
    private submitFinalBtn: HTMLButtonElement | null = null;
    private resendOtpBtn: HTMLButtonElement | null = null;
    private submitImages: SubmitReviewImageEntry[] = [];
    private submitOtpToken: string | null = null;
    private submitOtpSending = false;
    private submitReviewSubmitting = false;
    private readonly submitStepTwoNextBtnDefaultText = 'Continue';
    private readonly submitFinalBtnDefaultText = 'Submit review';
    private readonly resendOtpBtnDefaultText = 'Resend code';
    private submitDraft: SubmitReviewDraft = {
        fullName: '',
        rating: 0,
        title: '',
        review: '',
        email: '',
        otp: '',
    };
    private submitStep: SubmitStep = 1;

    private manageModal: HTMLElement | null = null;
    private manageBackdrop: HTMLElement | null = null;
    private manageEmailInput: HTMLInputElement | null = null;
    private manageEmailPreview: HTMLElement | null = null;
    private manageOtpInputs: NodeListOf<HTMLInputElement> | null = null;
    private manageStepPanels: NodeListOf<HTMLElement> | null = null;
    private manageStepLabel: HTMLElement | null = null;
    private manageModalTitle: HTMLElement | null = null;
    private manageList: HTMLElement | null = null;
    private manageEmptyEl: HTMLElement | null = null;
    private manageVerifyBtn: HTMLButtonElement | null = null;
    private manageStepOneNextBtn: HTMLButtonElement | null = null;
    private manageResendOtpBtn: HTMLButtonElement | null = null;
    private manageLogoutConfirm: HTMLElement | null = null;
    private manageItemTemplate: HTMLTemplateElement | null = null;
    private managePhotoTemplate: HTMLTemplateElement | null = null;
    private manageEmail = '';
    private manageOtp = '';
    private manageOtpToken: string | null = null;
    private manageOtpSending = false;
    private manageVerifying = false;
    private manageActionInProgress = false;
    private manageStep: ManageStep = 1;
    private manageSubmissions: ManagedSubmission[] = [];
    private editingSubmissionId: string | null = null;
    private readonly manageStepOneNextBtnDefaultText = 'Continue';
    private readonly manageVerifyBtnDefaultText = 'View submissions';
    private readonly manageResendOtpBtnDefaultText = 'Resend code';

    private productId: string | null = null;
    private activeFilter: ReviewFilter = 'all';
    private currentPage = 1;
    private hasNext = false;
    private loading = false;
    private loadingMore = false;
    private pageLimit = 10;

    constructor() {
        this.init();
    }

    private init(): void {
        this.section = document.querySelector('[data-product-reviews]');
        if (!this.section) {
            return;
        }

        this.productId = this.section.getAttribute('data-product-id');
        if (!this.productId) {
            const addToCartBtn = document.querySelector('[data-add-to-cart][data-product-id]');
            this.productId = addToCartBtn?.getAttribute('data-product-id') || null;
        }

        this.list = this.section.querySelector('[data-product-reviews-list]');
        this.filtersContainer = this.section.querySelector('[data-product-reviews-filters]');
        this.loadMoreBtn = this.section.querySelector('[data-product-reviews-load-more]');
        this.loadingEl = this.section.querySelector('[data-product-reviews-loading]');
        this.emptyEl = this.section.querySelector('[data-product-reviews-empty]');
        this.loadMoreWrap = this.section.querySelector('[data-product-reviews-load-more-wrap]');
        this.itemTemplate = document.getElementById('productReviewItemTemplate') as HTMLTemplateElement | null;
        this.mediaItemTemplate = document.getElementById('productReviewMediaItemTemplate') as HTMLTemplateElement | null;

        this.initSubmitModalElements();
        this.initManageModalElements();

        const limitAttr = this.section.getAttribute('data-product-reviews-limit');
        if (limitAttr) {
            const parsedLimit = parseInt(limitAttr, 10);
            if (!Number.isNaN(parsedLimit) && parsedLimit > 0) {
                this.pageLimit = parsedLimit;
            }
        }

        this.attachEventListeners();

        if (!this.productId) {
            this.setEmpty(true);
            this.setLoadMoreVisible(false);
            return;
        }

        this.loadReviews(true);
    }

    private attachEventListeners(): void {
        this.filtersContainer?.addEventListener('click', (event) => {
            const target = (event.target as HTMLElement | null)?.closest('[data-product-reviews-filter]') as HTMLElement | null;
            if (!target) {
                return;
            }

            const filter = (target.getAttribute('data-product-reviews-filter') || 'all') as ReviewFilter;
            if (filter === this.activeFilter) {
                return;
            }

            this.activeFilter = filter;
            this.setActiveFilterButton(filter);
            this.loadReviews(true);
        });

        this.loadMoreBtn?.addEventListener('click', () => {
            if (this.loading || this.loadingMore || !this.hasNext) {
                return;
            }
            this.loadReviews(false);
        });

        this.initSubmitModalListeners();
        this.initManageModalListeners();
    }

    private initSubmitModalElements(): void {
        this.submitModal = document.querySelector('[data-product-reviews-submit-modal]');
        if (!this.submitModal) {
            return;
        }

        this.submitBackdrop = this.submitModal.querySelector('[data-product-reviews-submit-backdrop]');
        this.submitNameInput = this.submitModal.querySelector('[data-product-reviews-submit-name]');
        this.submitTitleInput = this.submitModal.querySelector('[data-product-reviews-submit-title]');
        this.submitReviewInput = this.submitModal.querySelector('[data-product-reviews-submit-review]');
        this.submitEmailInput = this.submitModal.querySelector('[data-product-reviews-submit-email]');
        this.submitEmailPreview = this.submitModal.querySelector('[data-product-reviews-submit-email-preview]');
        this.submitRatingLabel = this.submitModal.querySelector('[data-product-reviews-submit-rating-label]');
        this.submitRatingButtons = this.submitModal.querySelectorAll('[data-product-reviews-submit-rating-star]');
        this.submitOtpInputs = this.submitModal.querySelectorAll('[data-product-reviews-submit-otp-digit]');
        this.submitStepPanels = this.submitModal.querySelectorAll('[data-product-reviews-submit-step]');
        this.submitStepDots = this.submitModal.querySelectorAll('[data-product-reviews-submit-step-dot]');
        this.submitStepLabel = this.submitModal.querySelector('[data-product-reviews-submit-step-label]');
        this.submitModalTitle = this.submitModal.querySelector('[data-product-reviews-submit-modal-title]');
        this.submitImageInput = this.submitModal.querySelector('[data-product-reviews-submit-image-input]');
        this.submitImageUploadBtn = this.submitModal.querySelector('[data-product-reviews-submit-image-upload]');
        this.submitImageList = this.submitModal.querySelector('[data-product-reviews-submit-image-list]');
        this.submitImageCount = this.submitModal.querySelector('[data-product-reviews-submit-image-count]');
        this.submitImagePreviewTemplate = document.getElementById('productReviewImagePreviewTemplate') as HTMLTemplateElement | null;
        this.submitStepTwoNextBtn = this.submitModal.querySelector('[data-product-reviews-submit-next="2"]');
        this.submitFinalBtn = this.submitModal.querySelector('[data-product-reviews-submit-final]');
        this.resendOtpBtn = this.submitModal.querySelector('[data-product-reviews-submit-resend-otp]');
    }

    private initSubmitModalListeners(): void {
        if (!this.submitModal) {
            return;
        }

        this.section?.querySelector('[data-product-reviews-submit]')?.addEventListener('click', () => {
            this.openSubmitModal();
        });

        this.submitModal.querySelectorAll('[data-product-reviews-submit-close]').forEach((button) => {
            button.addEventListener('click', () => this.closeSubmitModal());
        });

        this.submitBackdrop?.addEventListener('click', () => this.closeSubmitModal());

        this.submitModal.querySelectorAll('[data-product-reviews-submit-next]').forEach((button) => {
            button.addEventListener('click', () => {
                const step = parseInt(button.getAttribute('data-product-reviews-submit-next') || '0', 10);
                if (step === 1) {
                    this.handleSubmitStepOneNext();
                } else if (step === 2) {
                    void this.handleSubmitStepTwoNext();
                }
            });
        });

        this.submitModal.querySelectorAll('[data-product-reviews-submit-back]').forEach((button) => {
            button.addEventListener('click', () => {
                const step = parseInt(button.getAttribute('data-product-reviews-submit-back') || '0', 10);
                if (step === 2) {
                    this.setSubmitStep(1);
                } else if (step === 3) {
                    this.setSubmitStep(2);
                }
            });
        });

        this.submitModal.querySelector('[data-product-reviews-submit-final]')?.addEventListener('click', () => {
            void this.handleSubmitFinal();
        });

        this.resendOtpBtn?.addEventListener('click', () => {
            void this.handleResendOtp();
        });

        this.submitModal.querySelector('[data-product-reviews-submit-done]')?.addEventListener('click', () => {
            this.closeSubmitModal();
        });

        this.submitRatingButtons?.forEach((button) => {
            button.addEventListener('click', () => {
                const rating = parseInt(button.getAttribute('data-product-reviews-submit-rating-star') || '0', 10);
                if (rating >= 1 && rating <= 5) {
                    this.setSubmitRating(rating);
                }
            });

            button.addEventListener('mouseenter', () => {
                const hoverRating = parseInt(button.getAttribute('data-product-reviews-submit-rating-star') || '0', 10);
                this.paintSubmitRating(hoverRating, false);
            });

            button.addEventListener('mouseleave', () => {
                this.paintSubmitRating(this.submitDraft.rating, true);
            });
        });

        this.submitOtpInputs?.forEach((input, index) => {
            input.addEventListener('input', () => this.handleOtpInput(input, index));
            input.addEventListener('keydown', (event) => this.handleOtpKeydown(event, index));
            input.addEventListener('paste', (event) => this.handleOtpPaste(event));
        });

        this.submitImageUploadBtn?.addEventListener('click', () => {
            if (this.submitImages.length >= MAX_SUBMIT_IMAGES) {
                return;
            }
            this.submitImageInput?.click();
        });

        this.submitImageInput?.addEventListener('change', (event) => {
            this.handleSubmitImageSelection(event);
        });

        this.submitImageList?.addEventListener('click', (event) => {
            const removeButton = (event.target as HTMLElement | null)?.closest('[data-product-reviews-submit-image-remove]') as HTMLElement | null;
            if (!removeButton) {
                return;
            }

            const item = removeButton.closest('[data-product-reviews-submit-image-item]') as HTMLElement | null;
            const index = parseInt(item?.getAttribute('data-product-reviews-submit-image-index') || '-1', 10);
            if (index >= 0) {
                this.removeSubmitImage(index);
            }
        });

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') {
                if (this.isSubmitModalOpen()) {
                    this.closeSubmitModal();
                } else if (this.isManageModalOpen()) {
                    if (this.isManageLogoutConfirmOpen()) {
                        this.hideManageLogoutConfirm();
                    } else {
                        this.requestCloseManageModal();
                    }
                }
            }
        });
    }

    private initManageModalElements(): void {
        this.manageModal = document.querySelector('[data-product-reviews-manage-modal]');
        if (!this.manageModal) {
            return;
        }

        this.manageBackdrop = this.manageModal.querySelector('[data-product-reviews-manage-backdrop]');
        this.manageEmailInput = this.manageModal.querySelector('[data-product-reviews-manage-email]');
        this.manageEmailPreview = this.manageModal.querySelector('[data-product-reviews-manage-email-preview]');
        this.manageOtpInputs = this.manageModal.querySelectorAll('[data-product-reviews-manage-otp-digit]');
        this.manageStepPanels = this.manageModal.querySelectorAll('[data-product-reviews-manage-step]');
        this.manageStepLabel = this.manageModal.querySelector('[data-product-reviews-manage-step-label]');
        this.manageModalTitle = this.manageModal.querySelector('[data-product-reviews-manage-modal-title]');
        this.manageList = this.manageModal.querySelector('[data-product-reviews-manage-list]');
        this.manageEmptyEl = this.manageModal.querySelector('[data-product-reviews-manage-empty]');
        this.manageVerifyBtn = this.manageModal.querySelector('[data-product-reviews-manage-verify]');
        this.manageStepOneNextBtn = this.manageModal.querySelector('[data-product-reviews-manage-next="1"]');
        this.manageResendOtpBtn = this.manageModal.querySelector('[data-product-reviews-manage-resend-otp]');
        this.manageLogoutConfirm = this.manageModal.querySelector('[data-product-reviews-manage-logout-overlay]');
        this.manageItemTemplate = document.getElementById('productReviewManageItemTemplate') as HTMLTemplateElement | null;
        this.managePhotoTemplate = document.getElementById('productReviewManagePhotoTemplate') as HTMLTemplateElement | null;
    }

    private initManageModalListeners(): void {
        if (!this.manageModal) {
            return;
        }

        this.section?.querySelector('[data-product-reviews-manage]')?.addEventListener('click', () => {
            this.openManageModal();
        });

        this.manageModal.querySelectorAll('[data-product-reviews-manage-close]').forEach((button) => {
            button.addEventListener('click', () => this.requestCloseManageModal());
        });

        this.manageBackdrop?.addEventListener('click', () => this.requestCloseManageModal());

        this.manageModal.querySelector('[data-product-reviews-manage-logout-cancel]')?.addEventListener('click', (event) => {
            event.stopPropagation();
            this.hideManageLogoutConfirm();
        });

        this.manageModal.querySelector('button[data-product-reviews-manage-logout-confirm]')?.addEventListener('click', (event) => {
            event.stopPropagation();
            this.confirmManageLogout();
        });

        this.manageModal.querySelector('[data-product-reviews-manage-next="1"]')?.addEventListener('click', () => {
            void this.handleManageStepOneNext();
        });

        this.manageModal.querySelector('[data-product-reviews-manage-back="2"]')?.addEventListener('click', () => {
            this.setManageStep(1);
        });

        this.manageVerifyBtn?.addEventListener('click', () => {
            void this.handleManageVerify();
        });

        this.manageResendOtpBtn?.addEventListener('click', () => {
            void this.handleManageResendOtp();
        });

        this.manageOtpInputs?.forEach((input, index) => {
            input.addEventListener('input', () => this.handleManageOtpInput(input, index));
            input.addEventListener('keydown', (event) => this.handleManageOtpKeydown(event, index));
            input.addEventListener('paste', (event) => this.handleManageOtpPaste(event));
        });

        this.manageList?.addEventListener('click', (event) => {
            this.handleManageListClick(event);
        });

        this.manageList?.addEventListener('change', (event) => {
            void this.handleManagePhotoSelection(event);
        });
    }

    private openManageModal(): void {
        if (!this.manageModal) {
            return;
        }

        this.resetManageForm();
        this.manageModal.classList.remove('hidden');
        this.manageModal.setAttribute('aria-hidden', 'false');
        this.manageEmailInput?.focus();
    }

    private requestCloseManageModal(): void {
        if (!this.manageModal) {
            return;
        }

        if (this.isManageLogoutConfirmOpen()) {
            this.hideManageLogoutConfirm();
            return;
        }

        if (this.manageStep === 3) {
            this.showManageLogoutConfirm();
            return;
        }

        this.closeManageModal();
    }

    private showManageLogoutConfirm(): void {
        if (!this.manageLogoutConfirm) {
            return;
        }

        this.manageLogoutConfirm.classList.remove('hidden');
        this.manageLogoutConfirm.classList.add('flex');
        this.manageLogoutConfirm.setAttribute('aria-hidden', 'false');
        (this.manageModal?.querySelector('[data-product-reviews-manage-logout-cancel]') as HTMLButtonElement | null)?.focus();
    }

    private hideManageLogoutConfirm(): void {
        if (!this.manageLogoutConfirm) {
            return;
        }

        this.manageLogoutConfirm.classList.add('hidden');
        this.manageLogoutConfirm.classList.remove('flex');
        this.manageLogoutConfirm.setAttribute('aria-hidden', 'true');
    }

    private isManageLogoutConfirmOpen(): boolean {
        return Boolean(this.manageLogoutConfirm && !this.manageLogoutConfirm.classList.contains('hidden'));
    }

    private confirmManageLogout(): void {
        this.hideManageLogoutConfirm();
        this.closeManageModal();
    }

    private closeManageModal(): void {
        if (!this.manageModal) {
            return;
        }

        this.manageModal.classList.add('hidden');
        this.manageModal.setAttribute('aria-hidden', 'true');
        this.resetManageForm();
    }

    private isManageModalOpen(): boolean {
        return Boolean(this.manageModal && !this.manageModal.classList.contains('hidden'));
    }

    private resetManageForm(): void {
        this.manageEmail = '';
        this.manageOtp = '';
        this.manageOtpToken = null;
        this.manageOtpSending = false;
        this.manageVerifying = false;
        this.manageActionInProgress = false;
        this.editingSubmissionId = null;
        this.manageSubmissions = [];
        this.setManageStep(1);
        this.clearManageErrors();

        if (this.manageEmailInput) {
            this.manageEmailInput.value = '';
        }

        if (this.manageEmailPreview) {
            this.manageEmailPreview.textContent = 'you@example.com';
        }

        this.clearManageOtpInputs();

        if (this.manageList) {
            this.manageList.innerHTML = '';
        }

        this.manageEmptyEl?.classList.add('hidden');
        this.hideManageLogoutConfirm();
        this.resetManageActionButtons();
    }

    private buildManageAuthPayload(): { email: string; otp: string; token: string } {
        const email = this.manageEmail.trim();
        const otp = this.manageOtp || this.getManageOtpValue();
        const token = this.manageOtpToken;

        if (!email || !otp || !token) {
            throw new Error('Verification session expired. Please verify your email again.');
        }

        return { email, otp, token };
    }

    private mapApiReviewToSubmission(review: ManagedReviewApiItem): ManagedSubmission {
        const createdAt = review.createdAt
            ? new Date(review.createdAt).toISOString()
            : new Date().toISOString();

        return {
            id: review.id,
            productId: review.productId,
            productName: review.productName || 'Product',
            fullName: review.fullName,
            rating: review.rating,
            title: review.title,
            review: review.review,
            createdAt,
            photos: (review.media || [])
                .filter((item) => typeof item?.path === 'string' && item.path.trim().length > 0)
                .map((item) => ({
                    id: String(item.path),
                    path: String(item.path),
                    url: this.getReviewImageUrl(String(item.path)),
                })),
        };
    }

    private async fetchManageSubmissions(): Promise<ManagedSubmission[]> {
        const response = await fetch(`${REVIEWS_MANAGE_API}/list`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(this.buildManageAuthPayload()),
        });

        const data = (await response.json()) as ManagedReviewsListApiResponse;
        if (!response.ok) {
            throw new Error(data.error || 'Failed to load your submissions.');
        }

        return (data.reviews || []).map((review) => this.mapApiReviewToSubmission(review));
    }

    private replaceManagedSubmission(updatedReview: ManagedReviewApiItem): void {
        const mapped = this.mapApiReviewToSubmission(updatedReview);
        const index = this.manageSubmissions.findIndex((entry) => entry.id === mapped.id);
        if (index >= 0) {
            this.manageSubmissions[index] = mapped;
        }
    }

    private updateManagedSubmissionView(item: HTMLElement, submission: ManagedSubmission): void {
        const productEl = item.querySelector('[data-product-reviews-manage-product]');
        const dateEl = item.querySelector('[data-product-reviews-manage-date]') as HTMLTimeElement | null;
        const starsEl = item.querySelector('[data-product-reviews-manage-stars]') as HTMLElement | null;
        const titleEl = item.querySelector('[data-product-reviews-manage-title]');
        const bodyEl = item.querySelector('[data-product-reviews-manage-body]');
        const nameEl = item.querySelector('[data-product-reviews-manage-name]');

        if (productEl) {
            productEl.textContent = submission.productName;
        }

        if (dateEl) {
            dateEl.textContent = this.formatReviewDate(submission.createdAt);
            dateEl.dateTime = submission.createdAt;
        }

        if (starsEl) {
            starsEl.innerHTML = this.renderStarsHtml(submission.rating);
            starsEl.setAttribute('aria-label', `${submission.rating} out of 5 stars`);
        }

        if (titleEl) {
            titleEl.textContent = submission.title;
        }

        if (bodyEl) {
            bodyEl.textContent = submission.review;
        }

        if (nameEl) {
            nameEl.textContent = submission.fullName;
        }

        this.renderManageSubmissionPhotos(item, submission);
    }

    private setManageStep(step: ManageStep): void {
        this.manageStep = step;

        this.manageStepPanels?.forEach((panel) => {
            const panelStep = panel.getAttribute('data-product-reviews-manage-step');
            panel.classList.toggle('hidden', panelStep !== String(step));
        });

        if (step === 3) {
            if (this.manageStepLabel) {
                this.manageStepLabel.textContent = 'Your submissions';
            }
            if (this.manageModalTitle) {
                this.manageModalTitle.textContent = 'Manage your reviews';
            }
            this.renderManageSubmissions();
            return;
        }

        const stepTitles: Record<1 | 2, string> = {
            1: 'Verify your email',
            2: 'Enter verification code',
        };

        if (this.manageStepLabel) {
            this.manageStepLabel.textContent = `Step ${step} of 2`;
        }

        if (this.manageModalTitle) {
            this.manageModalTitle.textContent = stepTitles[step];
        }

        if (step === 2 && this.manageEmailPreview) {
            this.manageEmailPreview.textContent = this.manageEmail || 'you@example.com';
        }
    }

    private async handleManageStepOneNext(): Promise<void> {
        if (!this.validateManageEmail()) {
            return;
        }

        this.manageEmail = this.manageEmailInput?.value.trim() || '';
        if (this.manageEmailPreview) {
            this.manageEmailPreview.textContent = this.manageEmail;
        }

        const sent = await this.requestManageOtp(false);
        if (!sent) {
            return;
        }

        this.clearManageOtpInputs();
        this.setManageStep(2);
        this.setManageResendOtpEnabled(true);
        this.manageOtpInputs?.[0]?.focus();
    }

    private async handleManageResendOtp(): Promise<void> {
        if (this.manageOtpSending || !this.manageEmail) {
            return;
        }

        const sent = await this.requestManageOtp(true);
        if (!sent) {
            return;
        }

        this.clearManageOtpInputs();
        this.manageOtpInputs?.[0]?.focus();
    }

    private async requestManageOtp(invalidatePreviousToken: boolean): Promise<boolean> {
        if (this.manageOtpSending) {
            return false;
        }

        const email = this.manageEmail || this.manageEmailInput?.value.trim() || '';
        if (!email) {
            this.showManageError('email', 'Please enter a valid email address.');
            return false;
        }

        this.setManageOtpSending(true);
        this.clearManageError('otp');
        this.clearManageError('email');

        try {
            const payload: { email: string; previousToken?: string } = { email };
            if (invalidatePreviousToken && this.manageOtpToken) {
                payload.previousToken = this.manageOtpToken;
            }

            const response = await fetch(REVIEWS_OTP_API, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(payload),
            });

            const data = (await response.json()) as ReviewOtpApiResponse;
            if (!response.ok || !data.token) {
                throw new Error(data.message || data.error || 'Failed to send verification code.');
            }

            this.manageOtpToken = data.token;
            return true;
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Failed to send verification code.';
            if (this.manageStep === 2) {
                this.showManageError('otp', message);
            } else {
                this.showManageError('email', message);
            }
            return false;
        } finally {
            this.setManageOtpSending(false);
        }
    }

    private async handleManageVerify(): Promise<void> {
        if (!this.validateManageOtp()) {
            return;
        }

        if (!this.manageOtpToken) {
            this.showManageError('otp', 'Verification session expired. Please go back and request a new code.');
            return;
        }

        this.manageOtp = this.getManageOtpValue();
        this.setManageVerifying(true);
        this.clearManageError('otp');

        try {
            this.manageSubmissions = await this.fetchManageSubmissions();
            this.setManageStep(3);
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Failed to load your submissions.';
            this.showManageError('otp', message);
        } finally {
            this.setManageVerifying(false);
        }
    }

    private renderManageSubmissions(): void {
        if (!this.manageList) {
            return;
        }

        this.manageList.innerHTML = '';
        this.editingSubmissionId = null;

        if (this.manageSubmissions.length === 0) {
            this.manageEmptyEl?.classList.remove('hidden');
            return;
        }

        this.manageEmptyEl?.classList.add('hidden');

        this.manageSubmissions.forEach((submission) => {
            this.renderManageSubmissionItem(submission);
        });
    }

    private renderManageSubmissionItem(submission: ManagedSubmission): void {
        if (!this.manageList || !this.manageItemTemplate) {
            return;
        }

        const fragment = this.manageItemTemplate.content.cloneNode(true) as DocumentFragment;
        const item = fragment.querySelector('[data-product-reviews-manage-item]') as HTMLElement | null;
        const productEl = fragment.querySelector('[data-product-reviews-manage-product]');
        const dateEl = fragment.querySelector('[data-product-reviews-manage-date]') as HTMLTimeElement | null;
        const starsEl = fragment.querySelector('[data-product-reviews-manage-stars]') as HTMLElement | null;
        const titleEl = fragment.querySelector('[data-product-reviews-manage-title]');
        const bodyEl = fragment.querySelector('[data-product-reviews-manage-body]');
        const nameEl = fragment.querySelector('[data-product-reviews-manage-name]');

        if (item) {
            item.setAttribute('data-product-reviews-manage-item-id', submission.id);
        }

        if (productEl) {
            productEl.textContent = submission.productName;
        }

        if (dateEl) {
            dateEl.textContent = this.formatReviewDate(submission.createdAt);
            dateEl.dateTime = submission.createdAt;
        }

        if (starsEl) {
            starsEl.innerHTML = this.renderStarsHtml(submission.rating);
            starsEl.setAttribute('aria-label', `${submission.rating} out of 5 stars`);
        }

        if (titleEl) {
            titleEl.textContent = submission.title;
        }

        if (bodyEl) {
            bodyEl.textContent = submission.review;
        }

        if (nameEl) {
            nameEl.textContent = submission.fullName;
        }

        this.manageList.appendChild(fragment);

        const renderedItem = this.manageList.querySelector(
            `[data-product-reviews-manage-item-id="${submission.id}"]`,
        ) as HTMLElement | null;

        if (renderedItem) {
            this.renderManageSubmissionPhotos(renderedItem, submission);
        }
    }

    private renderManageSubmissionPhotos(item: HTMLElement, submission: ManagedSubmission): void {
        const photoList = item.querySelector('[data-product-reviews-manage-photo-list]') as HTMLElement | null;
        const photoCount = item.querySelector('[data-product-reviews-manage-photo-count]');
        const addPhotoBtn = item.querySelector('[data-product-reviews-manage-add-photo]') as HTMLButtonElement | null;
        const photoError = item.querySelector('[data-product-reviews-manage-photo-error]');

        if (!photoList) {
            return;
        }

        photoList.innerHTML = '';
        photoError?.classList.add('hidden');

        submission.photos.forEach((photo) => {
            if (!this.managePhotoTemplate) {
                return;
            }

            const fragment = this.managePhotoTemplate.content.cloneNode(true) as DocumentFragment;
            const photoItem = fragment.querySelector('[data-product-reviews-manage-photo-item]') as HTMLElement | null;
            const image = fragment.querySelector('[data-product-reviews-manage-photo-image]') as HTMLImageElement | null;

            if (photoItem) {
                photoItem.setAttribute('data-product-reviews-manage-photo-id', photo.id);
            }

            if (image) {
                image.src = photo.url;
                image.alt = `${submission.title} photo`;
            }

            photoList.appendChild(fragment);
        });

        const count = submission.photos.length;
        if (photoCount) {
            photoCount.textContent = `${count} / ${MAX_SUBMIT_IMAGES}`;
        }

        const isFull = count >= MAX_SUBMIT_IMAGES;
        const isUploading = this.manageActionInProgress;
        addPhotoBtn?.classList.toggle('is-disabled', isFull || isUploading);
        addPhotoBtn?.toggleAttribute('disabled', isFull || isUploading);
    }

    private handleManageListClick(event: Event): void {
        const target = event.target as HTMLElement | null;
        if (!target || !this.manageList) {
            return;
        }

        const item = target.closest('[data-product-reviews-manage-item]') as HTMLElement | null;
        if (!item) {
            return;
        }

        const submissionId = item.getAttribute('data-product-reviews-manage-item-id') || '';
        const submission = this.manageSubmissions.find((entry) => entry.id === submissionId);
        if (!submission) {
            return;
        }

        const editButton = target.closest('[data-product-reviews-manage-edit]');
        if (editButton) {
            this.closeManageDeleteConfirm(item);
            this.openManageEditForm(item, submission);
            return;
        }

        const deleteButton = target.closest('[data-product-reviews-manage-delete]');
        if (deleteButton) {
            this.openManageDeleteConfirm(item);
            return;
        }

        const deleteCancelButton = target.closest('[data-product-reviews-manage-delete-cancel]');
        if (deleteCancelButton) {
            this.closeManageDeleteConfirm(item);
            return;
        }

        const deleteConfirmButton = target.closest('button[data-product-reviews-manage-delete-confirm]');
        if (deleteConfirmButton) {
            void this.deleteManageSubmission(submission.id);
            return;
        }

        const photoDeleteCancelButton = target.closest('[data-product-reviews-manage-photo-delete-cancel]');
        if (photoDeleteCancelButton) {
            this.closeManagePhotoDeleteConfirm(item);
            return;
        }

        const photoDeleteConfirmButton = target.closest('button[data-product-reviews-manage-photo-delete-confirm]');
        if (photoDeleteConfirmButton) {
            const photoId = item.getAttribute('data-product-reviews-manage-pending-photo-id') || '';
            if (photoId) {
                void this.removeManagePhoto(submission, photoId, item);
            }
            return;
        }

        const cancelEditButton = target.closest('[data-product-reviews-manage-cancel-edit]');
        if (cancelEditButton) {
            this.closeManageEditForm(item);
            return;
        }

        const saveEditButton = target.closest('[data-product-reviews-manage-save-edit]');
        if (saveEditButton) {
            void this.saveManageEditForm(item, submission);
            return;
        }

        const removePhotoButton = target.closest('[data-product-reviews-manage-photo-remove]');
        if (removePhotoButton) {
            const photoItem = removePhotoButton.closest('[data-product-reviews-manage-photo-item]') as HTMLElement | null;
            const photoId = photoItem?.getAttribute('data-product-reviews-manage-photo-id') || '';
            if (photoId) {
                this.openManagePhotoDeleteConfirm(item, photoId);
            }
            return;
        }

        const addPhotoButton = target.closest('[data-product-reviews-manage-add-photo]');
        if (addPhotoButton) {
            const photoInput = item.querySelector('[data-product-reviews-manage-photo-input]') as HTMLInputElement | null;
            photoInput?.click();
            return;
        }

        const ratingButton = target.closest('[data-product-reviews-manage-edit-rating-star]') as HTMLElement | null;
        if (ratingButton && this.editingSubmissionId === submission.id) {
            const rating = parseInt(ratingButton.getAttribute('data-product-reviews-manage-edit-rating-star') || '0', 10);
            if (rating >= 1 && rating <= 5) {
                this.setManageEditRating(item, rating);
            }
        }
    }

    private async handleManagePhotoSelection(event: Event): Promise<void> {
        const input = event.target as HTMLInputElement | null;
        if (!input?.matches('[data-product-reviews-manage-photo-input]')) {
            return;
        }

        const item = input.closest('[data-product-reviews-manage-item]') as HTMLElement | null;
        const submissionId = item?.getAttribute('data-product-reviews-manage-item-id') || '';
        const submission = this.manageSubmissions.find((entry) => entry.id === submissionId);

        if (!item || !submission || this.manageActionInProgress) {
            return;
        }

        const selectedFiles = input.files ? Array.from(input.files) : [];
        if (selectedFiles.length === 0) {
            return;
        }

        const photoError = item.querySelector('[data-product-reviews-manage-photo-error]') as HTMLElement | null;
        photoError?.classList.add('hidden');

        const remainingSlots = MAX_SUBMIT_IMAGES - submission.photos.length;
        if (remainingSlots <= 0) {
            this.showManagePhotoError(item, `You can upload up to ${MAX_SUBMIT_IMAGES} images.`);
            input.value = '';
            return;
        }

        const { validFiles, invalidCount } = collectValidReviewImages(selectedFiles, remainingSlots);

        if (validFiles.length === 0) {
            this.showManagePhotoError(item, 'Please choose JPG, PNG, WEBP, or GIF images only.');
            input.value = '';
            return;
        }

        this.manageActionInProgress = true;
        this.setManagePhotoUploading(item, true);

        try {
            for (const file of validFiles) {
                const formData = new FormData();
                const auth = this.buildManageAuthPayload();
                formData.append('email', auth.email);
                formData.append('otp', auth.otp);
                formData.append('token', auth.token);
                formData.append('image', file, file.name || 'review-image');

                const response = await fetch(`${REVIEWS_MANAGE_API}/${submission.id}/photos`, {
                    method: 'POST',
                    body: formData,
                });

                const data = (await response.json()) as ManagedReviewMutationApiResponse;
                if (!response.ok || !data.review) {
                    throw new Error(data.error || 'Failed to upload photo.');
                }

                this.replaceManagedSubmission(data.review);
                const updatedSubmission = this.manageSubmissions.find((entry) => entry.id === submission.id);
                if (updatedSubmission) {
                    this.updateManagedSubmissionView(item, updatedSubmission);
                }
            }

            if (invalidCount > 0) {
                this.showManagePhotoError(item, 'Some files were skipped because only JPG, PNG, WEBP, or GIF images are allowed.');
            } else if (selectedFiles.length > validFiles.length) {
                this.showManagePhotoError(item, `Only ${MAX_SUBMIT_IMAGES} images can be uploaded.`);
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Failed to upload photo.';
            this.showManagePhotoError(item, message);
        } finally {
            this.manageActionInProgress = false;
            this.setManagePhotoUploading(item, false);
            input.value = '';
        }
    }

    private async removeManagePhoto(submission: ManagedSubmission, photoId: string, item: HTMLElement): Promise<void> {
        const photo = submission.photos.find((entry) => entry.id === photoId);
        if (!photo || this.manageActionInProgress) {
            return;
        }

        this.manageActionInProgress = true;
        const photoError = item.querySelector('[data-product-reviews-manage-photo-error]') as HTMLElement | null;
        photoError?.classList.add('hidden');

        try {
            const response = await fetch(`${REVIEWS_MANAGE_API}/${submission.id}/photos`, {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    ...this.buildManageAuthPayload(),
                    photoPath: photo.path,
                }),
            });

            const data = (await response.json()) as ManagedReviewMutationApiResponse;
            if (!response.ok || !data.review) {
                throw new Error(data.error || 'Failed to remove photo.');
            }

            this.replaceManagedSubmission(data.review);
            const updatedSubmission = this.manageSubmissions.find((entry) => entry.id === submission.id);
            if (updatedSubmission) {
                this.updateManagedSubmissionView(item, updatedSubmission);
            }

            this.closeManagePhotoDeleteConfirm(item);
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Failed to remove photo.';
            this.showManagePhotoError(item, message);
        } finally {
            this.manageActionInProgress = false;
        }
    }

    private openManageDeleteConfirm(item: HTMLElement): void {
        this.closeManageEditForm(item);
        this.closeManagePhotoDeleteConfirm(item);
        this.manageList?.querySelectorAll('[data-product-reviews-manage-delete-panel]').forEach((panel) => {
            if (panel !== item.querySelector('[data-product-reviews-manage-delete-panel]')) {
                panel.classList.add('hidden');
            }
        });

        const confirmPanel = item.querySelector('[data-product-reviews-manage-delete-panel]') as HTMLElement | null;
        confirmPanel?.classList.remove('hidden');
    }

    private closeManageDeleteConfirm(item: HTMLElement): void {
        const confirmPanel = item.querySelector('[data-product-reviews-manage-delete-panel]') as HTMLElement | null;
        confirmPanel?.classList.add('hidden');
    }

    private openManagePhotoDeleteConfirm(item: HTMLElement, photoId: string): void {
        this.closeManageDeleteConfirm(item);
        this.manageList?.querySelectorAll('[data-product-reviews-manage-photo-delete-panel]').forEach((panel) => {
            if (panel !== item.querySelector('[data-product-reviews-manage-photo-delete-panel]')) {
                panel.classList.add('hidden');
            }
        });

        item.setAttribute('data-product-reviews-manage-pending-photo-id', photoId);
        const confirmPanel = item.querySelector('[data-product-reviews-manage-photo-delete-panel]') as HTMLElement | null;
        confirmPanel?.classList.remove('hidden');
    }

    private closeManagePhotoDeleteConfirm(item: HTMLElement): void {
        item.removeAttribute('data-product-reviews-manage-pending-photo-id');
        const confirmPanel = item.querySelector('[data-product-reviews-manage-photo-delete-panel]') as HTMLElement | null;
        confirmPanel?.classList.add('hidden');
    }

    private async deleteManageSubmission(submissionId: string): Promise<void> {
        if (this.manageActionInProgress) {
            return;
        }

        const submissionIndex = this.manageSubmissions.findIndex((entry) => entry.id === submissionId);
        if (submissionIndex < 0) {
            return;
        }

        this.manageActionInProgress = true;

        try {
            const response = await fetch(`${REVIEWS_MANAGE_API}/${submissionId}`, {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(this.buildManageAuthPayload()),
            });

            const data = (await response.json()) as ManagedReviewDeleteApiResponse;
            if (!response.ok) {
                throw new Error(data.error || 'Failed to delete review.');
            }

            this.manageSubmissions.splice(submissionIndex, 1);

            if (this.editingSubmissionId === submissionId) {
                this.editingSubmissionId = null;
            }

            const item = this.manageList?.querySelector(
                `[data-product-reviews-manage-item-id="${submissionId}"]`,
            ) as HTMLElement | null;
            item?.remove();

            if (this.manageSubmissions.length === 0) {
                this.manageEmptyEl?.classList.remove('hidden');
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Failed to delete review.';
            const item = this.manageList?.querySelector(
                `[data-product-reviews-manage-item-id="${submissionId}"]`,
            ) as HTMLElement | null;
            const photoError = item?.querySelector('[data-product-reviews-manage-photo-error]') as HTMLElement | null;
            if (photoError) {
                photoError.textContent = message;
                photoError.classList.remove('hidden');
            }
        } finally {
            this.manageActionInProgress = false;
        }
    }

    private openManageEditForm(item: HTMLElement, submission: ManagedSubmission): void {
        const viewPanel = item.querySelector('[data-product-reviews-manage-item-view]') as HTMLElement | null;
        const editPanel = item.querySelector('[data-product-reviews-manage-item-edit]') as HTMLElement | null;
        const nameInput = item.querySelector('[data-product-reviews-manage-edit-name]') as HTMLInputElement | null;
        const titleInput = item.querySelector('[data-product-reviews-manage-edit-title]') as HTMLInputElement | null;
        const reviewInput = item.querySelector('[data-product-reviews-manage-edit-review]') as HTMLTextAreaElement | null;
        const editError = item.querySelector('[data-product-reviews-manage-edit-error]') as HTMLElement | null;

        if (!viewPanel || !editPanel) {
            return;
        }

        this.editingSubmissionId = submission.id;
        this.closeManageDeleteConfirm(item);
        this.closeManagePhotoDeleteConfirm(item);
        viewPanel.classList.add('hidden');
        editPanel.classList.remove('hidden');
        editError?.classList.add('hidden');

        if (nameInput) {
            nameInput.value = submission.fullName;
        }

        if (titleInput) {
            titleInput.value = submission.title;
        }

        if (reviewInput) {
            reviewInput.value = submission.review;
        }

        this.setManageEditRating(item, submission.rating);
        nameInput?.focus();
    }

    private closeManageEditForm(item: HTMLElement): void {
        const viewPanel = item.querySelector('[data-product-reviews-manage-item-view]') as HTMLElement | null;
        const editPanel = item.querySelector('[data-product-reviews-manage-item-edit]') as HTMLElement | null;
        const editError = item.querySelector('[data-product-reviews-manage-edit-error]') as HTMLElement | null;

        viewPanel?.classList.remove('hidden');
        editPanel?.classList.add('hidden');
        editError?.classList.add('hidden');
        this.editingSubmissionId = null;
    }

    private async saveManageEditForm(item: HTMLElement, submission: ManagedSubmission): Promise<void> {
        const nameInput = item.querySelector('[data-product-reviews-manage-edit-name]') as HTMLInputElement | null;
        const titleInput = item.querySelector('[data-product-reviews-manage-edit-title]') as HTMLInputElement | null;
        const reviewInput = item.querySelector('[data-product-reviews-manage-edit-review]') as HTMLTextAreaElement | null;
        const editError = item.querySelector('[data-product-reviews-manage-edit-error]') as HTMLElement | null;
        const saveButton = item.querySelector('[data-product-reviews-manage-save-edit]') as HTMLButtonElement | null;
        const rating = this.getManageEditRating(item);

        const fullName = nameInput?.value.trim() || '';
        const title = titleInput?.value.trim() || '';
        const review = reviewInput?.value.trim() || '';

        if (!fullName || !title || !review || !rating) {
            if (editError) {
                editError.textContent = 'Please complete your name, rating, title, and review before saving.';
                editError.classList.remove('hidden');
            }
            return;
        }

        if (this.manageActionInProgress) {
            return;
        }

        this.manageActionInProgress = true;
        editError?.classList.add('hidden');
        this.setActionButtonLoading(saveButton, true, 'Save changes', 'Saving...');

        try {
            const response = await fetch(`${REVIEWS_MANAGE_API}/${submission.id}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    ...this.buildManageAuthPayload(),
                    fullName,
                    rating,
                    title,
                    review,
                }),
            });

            const data = (await response.json()) as ManagedReviewMutationApiResponse;
            if (!response.ok || !data.review) {
                throw new Error(data.error || 'Failed to update review.');
            }

            this.replaceManagedSubmission(data.review);
            const updatedSubmission = this.manageSubmissions.find((entry) => entry.id === submission.id);
            if (updatedSubmission) {
                this.updateManagedSubmissionView(item, updatedSubmission);
            }

            this.closeManageEditForm(item);
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Failed to update review.';
            if (editError) {
                editError.textContent = message;
                editError.classList.remove('hidden');
            }
        } finally {
            this.manageActionInProgress = false;
            this.setActionButtonLoading(saveButton, false, 'Save changes', 'Saving...');
        }
    }

    private setManageEditRating(item: HTMLElement, rating: number): void {
        const ratingButtons = item.querySelectorAll('[data-product-reviews-manage-edit-rating-star]');
        const ratingLabel = item.querySelector('[data-product-reviews-manage-edit-rating-label]');

        ratingButtons.forEach((button) => {
            const starValue = parseInt(button.getAttribute('data-product-reviews-manage-edit-rating-star') || '0', 10);
            const isActive = rating > 0 && starValue <= rating;
            button.classList.toggle('is-active', isActive);
            button.classList.toggle('is-selected', isActive);
            button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        });

        if (ratingLabel) {
            ratingLabel.textContent = rating > 0 ? `${rating} star${rating > 1 ? 's' : ''} selected` : 'Select a rating';
        }

        item.setAttribute('data-product-reviews-manage-edit-rating-value', String(rating));
    }

    private getManageEditRating(item: HTMLElement): number {
        return parseInt(item.getAttribute('data-product-reviews-manage-edit-rating-value') || '0', 10);
    }

    private validateManageEmail(): boolean {
        this.clearManageErrors();
        const email = this.manageEmailInput?.value.trim() || '';
        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!email || !emailPattern.test(email)) {
            this.showManageError('email', 'Please enter a valid email address.');
            this.markManageFieldInvalid(this.manageEmailInput);
            return false;
        }

        return true;
    }

    private validateManageOtp(): boolean {
        this.clearManageErrors();
        const otp = this.getManageOtpValue();

        if (!/^\d{6}$/.test(otp)) {
            this.showManageError('otp', 'Please enter the 6-digit verification code.');
            this.manageOtpInputs?.forEach((input) => this.markManageFieldInvalid(input));
            return false;
        }

        return true;
    }

    private getManageOtpValue(): string {
        if (!this.manageOtpInputs || this.manageOtpInputs.length === 0) {
            return '';
        }

        return Array.from(this.manageOtpInputs)
            .map((input) => input.value.trim())
            .join('');
    }

    private handleManageOtpInput(input: HTMLInputElement, index: number): void {
        const sanitized = input.value.replace(/\D/g, '').slice(0, 1);
        input.value = sanitized;
        this.clearManageError('otp');
        input.classList.remove('product-reviews-submit-field-error');

        if (sanitized && index < (this.manageOtpInputs?.length || 0) - 1) {
            this.manageOtpInputs?.[index + 1]?.focus();
        }
    }

    private handleManageOtpKeydown(event: KeyboardEvent, index: number): void {
        if (event.key !== 'Backspace') {
            return;
        }

        const input = this.manageOtpInputs?.[index];
        if (!input) {
            return;
        }

        if (!input.value && index > 0) {
            const previousInput = this.manageOtpInputs?.[index - 1];
            if (previousInput) {
                previousInput.focus();
                previousInput.value = '';
            }
        }
    }

    private handleManageOtpPaste(event: ClipboardEvent): void {
        event.preventDefault();
        const pasted = event.clipboardData?.getData('text') || '';
        const digits = pasted.replace(/\D/g, '').slice(0, 6);
        if (!digits || !this.manageOtpInputs) {
            return;
        }

        this.manageOtpInputs.forEach((input, index) => {
            input.value = digits[index] || '';
            input.classList.remove('product-reviews-submit-field-error');
        });

        const focusIndex = Math.min(digits.length, this.manageOtpInputs.length) - 1;
        this.manageOtpInputs[Math.max(focusIndex, 0)]?.focus();
    }

    private clearManageOtpInputs(): void {
        this.manageOtpInputs?.forEach((input) => {
            input.value = '';
            input.classList.remove('product-reviews-submit-field-error');
        });
    }

    private setManageOtpSending(isSending: boolean): void {
        this.manageOtpSending = isSending;
        this.setActionButtonLoading(
            this.manageStepOneNextBtn,
            isSending,
            this.manageStepOneNextBtnDefaultText,
            'Sending code...',
        );

        if (!this.manageResendOtpBtn) {
            return;
        }

        if (isSending) {
            this.manageResendOtpBtn.disabled = true;
            this.manageResendOtpBtn.textContent = 'Sending...';
            this.manageResendOtpBtn.classList.add('opacity-60', 'cursor-not-allowed');
            return;
        }

        this.manageResendOtpBtn.textContent = this.manageResendOtpBtnDefaultText;
        this.manageResendOtpBtn.classList.remove('opacity-60', 'cursor-not-allowed');
        this.setManageResendOtpEnabled(this.manageStep === 2 && Boolean(this.manageOtpToken));
    }

    private setManageResendOtpEnabled(isEnabled: boolean): void {
        if (!this.manageResendOtpBtn) {
            return;
        }

        this.manageResendOtpBtn.disabled = !isEnabled || this.manageOtpSending;
    }

    private setManageVerifying(isVerifying: boolean): void {
        this.manageVerifying = isVerifying;
        this.setActionButtonLoading(
            this.manageVerifyBtn,
            isVerifying,
            this.manageVerifyBtnDefaultText,
            'Loading...',
        );
    }

    private resetManageActionButtons(): void {
        this.setActionButtonLoading(this.manageStepOneNextBtn, false, this.manageStepOneNextBtnDefaultText, 'Sending code...');
        this.setActionButtonLoading(this.manageVerifyBtn, false, this.manageVerifyBtnDefaultText, 'Loading...');
        this.setActionButtonLoading(this.manageResendOtpBtn, false, this.manageResendOtpBtnDefaultText, 'Sending...');
    }

    private showManageError(field: string, message: string): void {
        const errorEl = this.manageModal?.querySelector(`[data-product-reviews-manage-error="${field}"]`);
        if (errorEl) {
            errorEl.textContent = message;
            errorEl.classList.remove('hidden');
        }
    }

    private showManagePhotoError(item: HTMLElement, message: string): void {
        const errorEl = item.querySelector('[data-product-reviews-manage-photo-error]');
        if (errorEl) {
            errorEl.textContent = message;
            errorEl.classList.remove('hidden');
        }
    }

    private clearManageError(field: string): void {
        const errorEl = this.manageModal?.querySelector(`[data-product-reviews-manage-error="${field}"]`);
        errorEl?.classList.add('hidden');
    }

    private clearManageErrors(): void {
        this.manageModal?.querySelectorAll('[data-product-reviews-manage-error]').forEach((errorEl) => {
            errorEl.classList.add('hidden');
        });

        [
            this.manageEmailInput,
            ...(this.manageOtpInputs ? Array.from(this.manageOtpInputs) : []),
        ].forEach((field) => field?.classList.remove('product-reviews-submit-field-error'));
    }

    private markManageFieldInvalid(field: HTMLElement | null | undefined): void {
        field?.classList.add('product-reviews-submit-field-error');
    }

    private openSubmitModal(): void {
        if (!this.submitModal) {
            return;
        }

        this.resetSubmitForm();
        this.submitModal.classList.remove('hidden');
        this.submitModal.setAttribute('aria-hidden', 'false');
        this.submitNameInput?.focus();
    }

    private closeSubmitModal(): void {
        if (!this.submitModal) {
            return;
        }

        this.submitModal.classList.add('hidden');
        this.submitModal.setAttribute('aria-hidden', 'true');
        this.resetSubmitForm();
    }

    private isSubmitModalOpen(): boolean {
        return Boolean(this.submitModal && !this.submitModal.classList.contains('hidden'));
    }

    private resetSubmitForm(): void {
        this.submitDraft = {
            fullName: '',
            rating: 0,
            title: '',
            review: '',
            email: '',
            otp: '',
        };
        this.submitOtpToken = null;
        this.submitOtpSending = false;
        this.submitReviewSubmitting = false;
        this.setSubmitStep(1);
        this.clearSubmitErrors();
        this.setResendOtpEnabled(false);
        this.resetSubmitActionButtons();

        if (this.submitNameInput) this.submitNameInput.value = '';
        if (this.submitTitleInput) this.submitTitleInput.value = '';
        if (this.submitReviewInput) this.submitReviewInput.value = '';
        if (this.submitEmailInput) this.submitEmailInput.value = '';
        if (this.submitEmailPreview) this.submitEmailPreview.textContent = 'you@example.com';
        if (this.submitRatingLabel) this.submitRatingLabel.textContent = 'Select a rating';

        this.submitOtpInputs?.forEach((input) => {
            input.value = '';
        });

        this.paintSubmitRating(0, true);
        this.clearSubmitImages();
    }

    private clearSubmitImages(): void {
        this.submitImages.forEach((entry) => {
            URL.revokeObjectURL(entry.previewUrl);
        });
        this.submitImages = [];

        if (this.submitImageInput) {
            this.submitImageInput.value = '';
        }

        if (this.submitImageList) {
            this.submitImageList.innerHTML = '';
            this.submitImageList.classList.add('hidden');
        }

        this.updateSubmitImageUi();
    }

    private updateSubmitImageUi(): void {
        const count = this.submitImages.length;
        if (this.submitImageCount) {
            this.submitImageCount.textContent = `${count} / ${MAX_SUBMIT_IMAGES}`;
        }

        const isFull = count >= MAX_SUBMIT_IMAGES;
        this.submitImageUploadBtn?.classList.toggle('is-disabled', isFull);
        this.submitImageList?.classList.toggle('hidden', count === 0);
    }

    private setManagePhotoUploading(item: HTMLElement, isUploading: boolean): void {
        const addPhotoBtn = item.querySelector('[data-product-reviews-manage-add-photo]') as HTMLButtonElement | null;
        item.querySelector('[data-product-reviews-manage-add-photo-idle]')?.classList.toggle('hidden', isUploading);
        item.querySelector('[data-product-reviews-manage-add-photo-loading]')?.classList.toggle('hidden', !isUploading);
        addPhotoBtn?.classList.toggle('is-uploading', isUploading);
        addPhotoBtn?.toggleAttribute('disabled', isUploading);
        item.querySelector('[data-product-reviews-manage-photo-input]')?.toggleAttribute('disabled', isUploading);
    }

    private handleSubmitImageSelection(event: Event): void {
        const input = event.target as HTMLInputElement | null;
        const selectedFiles = input?.files ? Array.from(input.files) : [];
        if (selectedFiles.length === 0) {
            return;
        }

        this.clearSubmitError('images');

        const remainingSlots = MAX_SUBMIT_IMAGES - this.submitImages.length;
        if (remainingSlots <= 0) {
            this.showSubmitError('images', `You can upload up to ${MAX_SUBMIT_IMAGES} images.`);
            if (input) input.value = '';
            return;
        }

        const { validFiles, invalidCount } = collectValidReviewImages(selectedFiles, remainingSlots);

        if (validFiles.length === 0) {
            this.showSubmitError('images', 'Please choose JPG, PNG, WEBP, or GIF images only.');
            if (input) input.value = '';
            return;
        }

        validFiles.forEach((file) => {
            this.submitImages.push({
                file,
                previewUrl: URL.createObjectURL(file),
            });
        });

        if (invalidCount > 0) {
            this.showSubmitError('images', 'Some files were skipped because only JPG, PNG, WEBP, or GIF images are allowed.');
        } else if (selectedFiles.length > validFiles.length) {
            this.showSubmitError('images', `Only ${MAX_SUBMIT_IMAGES} images can be uploaded.`);
        }

        this.renderSubmitImagePreviews();
        this.updateSubmitImageUi();

        if (input) {
            input.value = '';
        }
    }

    private renderSubmitImagePreviews(): void {
        if (!this.submitImageList || !this.submitImagePreviewTemplate) {
            return;
        }

        this.submitImageList.innerHTML = '';

        this.submitImages.forEach((entry, index) => {
            const fragment = this.submitImagePreviewTemplate!.content.cloneNode(true) as DocumentFragment;
            const item = fragment.querySelector('[data-product-reviews-submit-image-item]') as HTMLElement | null;
            const preview = fragment.querySelector('[data-product-reviews-submit-image-preview]') as HTMLImageElement | null;

            if (item) {
                item.setAttribute('data-product-reviews-submit-image-index', String(index));
            }

            if (preview) {
                preview.src = entry.previewUrl;
                preview.alt = entry.file.name || `Review photo ${index + 1}`;
            }

            this.submitImageList.appendChild(fragment);
        });
    }

    private removeSubmitImage(index: number): void {
        const entry = this.submitImages[index];
        if (!entry) {
            return;
        }

        URL.revokeObjectURL(entry.previewUrl);
        this.submitImages.splice(index, 1);
        this.clearSubmitError('images');
        this.renderSubmitImagePreviews();
        this.updateSubmitImageUi();
    }

    private buildSubmitFormData(): FormData {
        const formData = new FormData();
        formData.append('productId', this.productId || '');
        formData.append('fullName', this.submitDraft.fullName);
        formData.append('rating', String(this.submitDraft.rating));
        formData.append('title', this.submitDraft.title);
        formData.append('review', this.submitDraft.review);
        formData.append('email', this.submitDraft.email);
        formData.append('otp', this.submitDraft.otp);
        if (this.submitOtpToken) {
            formData.append('token', this.submitOtpToken);
        }

        this.submitImages.forEach((entry, index) => {
            formData.append('images', entry.file, entry.file.name || `review-image-${index + 1}`);
        });

        return formData;
    }

    private setSubmitStep(step: SubmitStep): void {
        this.submitStep = step;

        this.submitStepPanels?.forEach((panel) => {
            const panelStep = panel.getAttribute('data-product-reviews-submit-step');
            panel.classList.toggle('hidden', panelStep !== String(step));
        });

        if (step === 'success') {
            if (this.submitStepLabel) this.submitStepLabel.textContent = 'Complete';
            if (this.submitModalTitle) this.submitModalTitle.textContent = 'Review submitted';
            this.submitStepDots?.forEach((dot) => {
                dot.classList.remove('is-active');
                dot.classList.add('is-complete');
            });
            return;
        }

        if (this.submitStepLabel) {
            this.submitStepLabel.textContent = `Step ${step} of 3`;
        }

        const stepTitles: Record<1 | 2 | 3, string> = {
            1: 'Write your review',
            2: 'Verify your email',
            3: 'Enter verification code',
        };

        if (this.submitModalTitle) {
            this.submitModalTitle.textContent = stepTitles[step];
        }

        this.submitStepDots?.forEach((dot) => {
            const dotStep = parseInt(dot.getAttribute('data-product-reviews-submit-step-dot') || '0', 10);
            dot.classList.toggle('is-active', dotStep === step);
            dot.classList.toggle('is-complete', dotStep < step);
        });

        if (step === 3 && this.submitEmailPreview) {
            this.submitEmailPreview.textContent = this.submitDraft.email || 'you@example.com';
        }
    }

    private setSubmitRating(rating: number): void {
        this.submitDraft.rating = rating;
        this.paintSubmitRating(rating, true);
        this.clearSubmitError('rating');

        if (this.submitRatingLabel) {
            this.submitRatingLabel.textContent = `${rating} star${rating > 1 ? 's' : ''} selected`;
        }
    }

    private paintSubmitRating(rating: number, persistSelection: boolean): void {
        this.submitRatingButtons?.forEach((button) => {
            const starValue = parseInt(button.getAttribute('data-product-reviews-submit-rating-star') || '0', 10);
            const isActive = rating > 0 && starValue <= rating;
            button.classList.toggle('is-active', isActive);
            if (persistSelection) {
                button.classList.toggle('is-selected', isActive);
                button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            }
        });
    }

    private handleSubmitStepOneNext(): void {
        if (!this.validateSubmitStepOne()) {
            return;
        }

        this.submitDraft.fullName = this.submitNameInput?.value.trim() || '';
        this.submitDraft.title = this.submitTitleInput?.value.trim() || '';
        this.submitDraft.review = this.submitReviewInput?.value.trim() || '';
        this.setSubmitStep(2);
        this.submitEmailInput?.focus();
    }

    private async handleSubmitStepTwoNext(): Promise<void> {
        if (!this.validateSubmitStepTwo()) {
            return;
        }

        this.submitDraft.email = this.submitEmailInput?.value.trim() || '';
        if (this.submitEmailPreview) {
            this.submitEmailPreview.textContent = this.submitDraft.email;
        }

        const invalidatePreviousToken = Boolean(this.submitOtpToken);
        const sent = await this.requestReviewOtp(invalidatePreviousToken);
        if (!sent) {
            return;
        }

        this.clearOtpInputs();
        this.setSubmitStep(3);
        this.setResendOtpEnabled(true);
        this.submitOtpInputs?.[0]?.focus();
    }

    private async handleResendOtp(): Promise<void> {
        if (this.submitOtpSending || !this.submitDraft.email) {
            return;
        }

        const sent = await this.requestReviewOtp(true);
        if (!sent) {
            return;
        }

        this.clearOtpInputs();
        this.submitOtpInputs?.[0]?.focus();
    }

    private async requestReviewOtp(invalidatePreviousToken: boolean): Promise<boolean> {
        if (this.submitOtpSending) {
            return false;
        }

        const email = this.submitDraft.email || this.submitEmailInput?.value.trim() || '';
        if (!email) {
            this.showSubmitError('email', 'Please enter a valid email address.');
            return false;
        }

        this.setSubmitOtpSending(true);
        this.clearSubmitError('otp');
        this.clearSubmitError('email');

        try {
            const payload: { email: string; previousToken?: string } = { email };
            if (invalidatePreviousToken && this.submitOtpToken) {
                payload.previousToken = this.submitOtpToken;
            }

            const response = await fetch(REVIEWS_OTP_API, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(payload),
            });

            const data = (await response.json()) as ReviewOtpApiResponse;
            if (!response.ok || !data.token) {
                throw new Error(data.message || data.error || 'Failed to send verification code.');
            }

            this.submitOtpToken = data.token;
            return true;
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Failed to send verification code.';
            if (this.submitStep === 3) {
                this.showSubmitError('otp', message);
            } else {
                this.showSubmitError('email', message);
            }
            return false;
        } finally {
            this.setSubmitOtpSending(false);
        }
    }

    private async handleSubmitFinal(): Promise<void> {
        if (!this.validateSubmitStepThree()) {
            return;
        }

        if (!this.submitOtpToken) {
            this.showSubmitError('otp', 'Verification session expired. Please go back and request a new code.');
            return;
        }

        if (!this.productId) {
            this.showSubmitError('otp', 'Product not found. Please refresh the page and try again.');
            return;
        }

        this.submitDraft.otp = this.getOtpValue();
        const formData = this.buildSubmitFormData();

        this.setSubmitReviewSubmitting(true);
        this.clearSubmitError('otp');

        try {
            const response = await fetch(REVIEWS_API, {
                method: 'POST',
                body: formData,
            });

            const data = (await response.json()) as ReviewSubmitApiResponse;
            if (!response.ok) {
                throw new Error(data.error || 'Failed to submit review.');
            }

            this.setSubmitStep('success');
            void this.loadReviews(true);
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Failed to submit review.';
            this.showSubmitError('otp', message);
        } finally {
            this.setSubmitReviewSubmitting(false);
        }
    }

    private clearOtpInputs(): void {
        this.submitDraft.otp = '';
        this.submitOtpInputs?.forEach((input) => {
            input.value = '';
            input.classList.remove('product-reviews-submit-field-error');
        });
    }

    private setSubmitOtpSending(isSending: boolean): void {
        this.submitOtpSending = isSending;
        this.setActionButtonLoading(
            this.submitStepTwoNextBtn,
            isSending,
            this.submitStepTwoNextBtnDefaultText,
            'Sending code...',
        );

        if (!this.resendOtpBtn) {
            return;
        }

        if (isSending) {
            this.resendOtpBtn.disabled = true;
            this.resendOtpBtn.textContent = 'Sending...';
            this.resendOtpBtn.classList.add('opacity-60', 'cursor-not-allowed');
            return;
        }

        this.resendOtpBtn.textContent = this.resendOtpBtnDefaultText;
        this.resendOtpBtn.classList.remove('opacity-60', 'cursor-not-allowed');
        this.setResendOtpEnabled(this.submitStep === 3 && Boolean(this.submitOtpToken));
    }

    private setSubmitReviewSubmitting(isSubmitting: boolean): void {
        this.submitReviewSubmitting = isSubmitting;
        this.setActionButtonLoading(
            this.submitFinalBtn,
            isSubmitting,
            this.submitFinalBtnDefaultText,
            'Submitting...',
        );
        this.submitModal?.querySelectorAll('[data-product-reviews-submit-back="3"]').forEach((button) => {
            button.toggleAttribute('disabled', isSubmitting);
        });
    }

    private setResendOtpEnabled(isEnabled: boolean): void {
        if (!this.resendOtpBtn) {
            return;
        }

        this.resendOtpBtn.disabled = !isEnabled || this.submitOtpSending || this.submitReviewSubmitting;
    }

    private resetSubmitActionButtons(): void {
        this.setActionButtonLoading(this.submitStepTwoNextBtn, false, this.submitStepTwoNextBtnDefaultText, 'Sending code...');
        this.setActionButtonLoading(this.submitFinalBtn, false, this.submitFinalBtnDefaultText, 'Submitting...');
        this.setActionButtonLoading(this.resendOtpBtn, false, this.resendOtpBtnDefaultText, 'Sending...');
    }

    private setActionButtonLoading(
        button: HTMLButtonElement | null,
        isLoading: boolean,
        defaultText: string,
        loadingText: string,
    ): void {
        if (!button) {
            return;
        }

        button.disabled = isLoading;
        button.textContent = isLoading ? loadingText : defaultText;
        button.classList.toggle('opacity-60', isLoading);
        button.classList.toggle('cursor-not-allowed', isLoading);
    }

    private validateSubmitStepOne(): boolean {
        this.clearSubmitErrors();
        let isValid = true;

        const fullName = this.submitNameInput?.value.trim() || '';
        const title = this.submitTitleInput?.value.trim() || '';
        const review = this.submitReviewInput?.value.trim() || '';

        if (!fullName) {
            this.showSubmitError('name', 'Please enter your name.');
            this.markSubmitFieldInvalid(this.submitNameInput);
            isValid = false;
        }

        if (!this.submitDraft.rating) {
            this.showSubmitError('rating', 'Please select a star rating.');
            isValid = false;
        }

        if (!title) {
            this.showSubmitError('title', 'Please enter a review title.');
            this.markSubmitFieldInvalid(this.submitTitleInput);
            isValid = false;
        }

        if (!review) {
            this.showSubmitError('review', 'Please write your review.');
            this.markSubmitFieldInvalid(this.submitReviewInput);
            isValid = false;
        }

        return isValid;
    }

    private validateSubmitStepTwo(): boolean {
        this.clearSubmitErrors();
        const email = this.submitEmailInput?.value.trim() || '';
        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!email || !emailPattern.test(email)) {
            this.showSubmitError('email', 'Please enter a valid email address.');
            this.markSubmitFieldInvalid(this.submitEmailInput);
            return false;
        }

        return true;
    }

    private validateSubmitStepThree(): boolean {
        this.clearSubmitErrors();
        const otp = this.getOtpValue();

        if (!/^\d{6}$/.test(otp)) {
            this.showSubmitError('otp', 'Please enter the 6-digit verification code.');
            this.submitOtpInputs?.forEach((input) => this.markSubmitFieldInvalid(input));
            return false;
        }

        return true;
    }

    private getOtpValue(): string {
        if (!this.submitOtpInputs || this.submitOtpInputs.length === 0) {
            return '';
        }

        return Array.from(this.submitOtpInputs)
            .map((input) => input.value.trim())
            .join('');
    }

    private handleOtpInput(input: HTMLInputElement, index: number): void {
        const sanitized = input.value.replace(/\D/g, '').slice(0, 1);
        input.value = sanitized;
        this.clearSubmitError('otp');
        input.classList.remove('product-reviews-submit-field-error');

        if (sanitized && index < (this.submitOtpInputs?.length || 0) - 1) {
            this.submitOtpInputs?.[index + 1]?.focus();
        }
    }

    private handleOtpKeydown(event: KeyboardEvent, index: number): void {
        if (event.key !== 'Backspace') {
            return;
        }

        const input = this.submitOtpInputs?.[index];
        if (!input) {
            return;
        }

        if (!input.value && index > 0) {
            const previousInput = this.submitOtpInputs?.[index - 1];
            if (previousInput) {
                previousInput.focus();
                previousInput.value = '';
            }
        }
    }

    private handleOtpPaste(event: ClipboardEvent): void {
        event.preventDefault();
        const pasted = event.clipboardData?.getData('text') || '';
        const digits = pasted.replace(/\D/g, '').slice(0, 6);
        if (!digits || !this.submitOtpInputs) {
            return;
        }

        this.submitOtpInputs.forEach((input, index) => {
            input.value = digits[index] || '';
            input.classList.remove('product-reviews-submit-field-error');
        });

        const focusIndex = Math.min(digits.length, this.submitOtpInputs.length) - 1;
        this.submitOtpInputs[Math.max(focusIndex, 0)]?.focus();
    }

    private showSubmitError(field: string, message: string): void {
        const errorEl = this.submitModal?.querySelector(`[data-product-reviews-submit-error="${field}"]`);
        if (errorEl) {
            errorEl.textContent = message;
            errorEl.classList.remove('hidden');
        }
    }

    private clearSubmitError(field: string): void {
        const errorEl = this.submitModal?.querySelector(`[data-product-reviews-submit-error="${field}"]`);
        errorEl?.classList.add('hidden');
    }

    private clearSubmitErrors(): void {
        this.submitModal?.querySelectorAll('[data-product-reviews-submit-error]').forEach((errorEl) => {
            errorEl.classList.add('hidden');
        });

        [
            this.submitNameInput,
            this.submitTitleInput,
            this.submitReviewInput,
            this.submitEmailInput,
            ...(this.submitOtpInputs ? Array.from(this.submitOtpInputs) : []),
        ].forEach((field) => field?.classList.remove('product-reviews-submit-field-error'));
    }

    private markSubmitFieldInvalid(field: HTMLElement | null | undefined): void {
        field?.classList.add('product-reviews-submit-field-error');
    }

    private setActiveFilterButton(filter: ReviewFilter): void {
        this.filtersContainer?.querySelectorAll('[data-product-reviews-filter]').forEach((button) => {
            const btn = button as HTMLElement;
            const value = btn.getAttribute('data-product-reviews-filter') || 'all';
            const isActive = value === filter;
            btn.classList.toggle('is-active', isActive);
            btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        });
    }

    private setLoading(isLoading: boolean): void {
        this.loadingEl?.classList.toggle('hidden', !isLoading);
    }

    private setEmpty(isEmpty: boolean): void {
        this.emptyEl?.classList.toggle('hidden', !isEmpty);
    }

    private setLoadMoreVisible(isVisible: boolean): void {
        this.loadMoreWrap?.classList.toggle('hidden', !isVisible);
    }

    private setLoadMoreLoading(isLoading: boolean): void {
        this.loadMoreBtn?.toggleAttribute('disabled', isLoading);
        this.loadMoreBtn?.classList.toggle('opacity-60', isLoading);
        this.loadMoreBtn?.classList.toggle('cursor-not-allowed', isLoading);
    }

    private async loadReviews(reset: boolean): Promise<void> {
        if (!this.productId || !this.list) {
            return;
        }

        if (reset) {
            if (this.loading) {
                return;
            }
            this.currentPage = 1;
            this.hasNext = false;
            this.loading = true;
            this.list.innerHTML = '';
            this.setEmpty(false);
            this.setLoadMoreVisible(false);
            this.setLoading(true);
        } else {
            if (this.loadingMore || !this.hasNext) {
                return;
            }
            this.currentPage += 1;
            this.loadingMore = true;
            this.setLoadMoreLoading(true);
        }

        try {
            const url = new URL(REVIEWS_API, window.location.origin);
            url.searchParams.set('productId', this.productId);
            url.searchParams.set('page', String(this.currentPage));
            url.searchParams.set('limit', String(this.pageLimit));
            if (this.activeFilter !== 'all') {
                url.searchParams.set('rating', this.activeFilter);
            }

            const response = await fetch(url.toString());
            if (!response.ok) {
                throw new Error(`Failed to fetch reviews: ${response.statusText}`);
            }

            const data = (await response.json()) as ReviewsApiResponse;
            const reviews = Array.isArray(data?.reviews) ? data.reviews : [];
            this.hasNext = Boolean(data?.pagination?.hasNext);

            if (reset) {
                this.renderReviews(reviews);
                this.setEmpty(reviews.length === 0);
            } else {
                this.renderReviews(reviews);
            }

            this.setLoadMoreVisible(this.hasNext);
        } catch (error) {
            console.error('Error loading product reviews:', error);
            if (reset) {
                this.list.innerHTML = '';
                this.setEmpty(true);
            } else {
                this.currentPage = Math.max(1, this.currentPage - 1);
            }
            this.setLoadMoreVisible(false);
        } finally {
            if (reset) {
                this.loading = false;
                this.setLoading(false);
            } else {
                this.loadingMore = false;
                this.setLoadMoreLoading(false);
            }
        }
    }

    private renderReviews(reviews: ProductReview[]): void {
        if (!this.list || !this.itemTemplate) {
            return;
        }

        reviews.forEach((review) => {
            const fragment = this.itemTemplate!.content.cloneNode(true) as DocumentFragment;
            const item = fragment.querySelector('[data-product-reviews-item]') as HTMLElement | null;
            const titleEl = fragment.querySelector('[data-product-review-title]');
            const nameEl = fragment.querySelector('[data-product-review-name]');
            const dateEl = fragment.querySelector('[data-product-review-date]') as HTMLTimeElement | null;
            const dateWrapEl = fragment.querySelector('[data-product-review-date-wrap]') as HTMLElement | null;
            const bodyEl = fragment.querySelector('[data-product-review-body]');
            const starsEl = fragment.querySelector('[data-product-review-stars]') as HTMLElement | null;
            const mediaEl = fragment.querySelector('[data-product-review-media]') as HTMLElement | null;

            const rating = Math.min(5, Math.max(1, Math.round(Number(review.rating) || 0)));
            const title = review.title || 'Review';
            const fullName = review.fullName || 'Customer';
            const body = review.review || '';

            if (item) {
                item.setAttribute('data-rating', String(rating));
            }

            if (titleEl) {
                titleEl.textContent = title;
            }

            if (nameEl) {
                nameEl.textContent = fullName;
            }

            if (dateEl) {
                const formattedDate = this.formatReviewDate(review.createdAt);
                if (formattedDate) {
                    dateEl.textContent = formattedDate;
                    if (review.createdAt) {
                        dateEl.dateTime = review.createdAt;
                    }
                    dateWrapEl?.classList.remove('hidden');
                } else {
                    dateWrapEl?.classList.add('hidden');
                }
            }

            if (bodyEl) {
                bodyEl.textContent = body;
            }

            if (starsEl) {
                starsEl.innerHTML = this.renderStarsHtml(rating);
                starsEl.setAttribute('aria-label', `${rating} out of 5 stars`);
            }

            this.renderReviewMedia(mediaEl, review.media, title);

            this.list!.appendChild(fragment);

            if (mediaEl && !mediaEl.classList.contains('hidden')) {
                this.setupReviewMediaViewer(mediaEl);
            }
        });
    }

    private getReviewImageUrl(path: string): string {
        const resolver = (window as any).__getReviewImageUrl;
        if (typeof resolver === 'function') {
            return resolver(path);
        }
        return path;
    }

    private renderReviewMedia(
        container: HTMLElement | null,
        media: Array<{ path?: string }> | undefined,
        reviewTitle: string,
    ): void {
        if (!container) {
            return;
        }

        container.innerHTML = '';

        const mediaItems = Array.isArray(media)
            ? media.filter((item) => typeof item?.path === 'string' && item.path.trim().length > 0)
            : [];

        if (mediaItems.length === 0 || !this.mediaItemTemplate) {
            container.classList.add('hidden');
            return;
        }

        mediaItems.forEach((item, index) => {
            const imageUrl = this.getReviewImageUrl(String(item.path));
            const fragment = this.mediaItemTemplate!.content.cloneNode(true) as DocumentFragment;
            const image = fragment.querySelector('[data-product-review-media-image]') as HTMLImageElement | null;

            if (image) {
                image.src = imageUrl;
                image.alt = `${reviewTitle} photo ${index + 1}`;
            }

            container.appendChild(fragment);
        });

        container.classList.remove('hidden');
    }

    private setupReviewMediaViewer(container: HTMLElement): void {
        if ((container as any)._reviewMediaViewerSetup) {
            return;
        }

        (container as any)._reviewMediaViewerSetup = true;

        container.addEventListener('click', (event) => {
            const target = event.target as HTMLElement | null;
            if (!target || target.tagName !== 'IMG') {
                return;
            }

            const images = Array.from(container.querySelectorAll('img'));
            const index = images.indexOf(target as HTMLImageElement);
            if (index < 0) {
                return;
            }

            event.preventDefault();

            let viewer = (container as any)._reviewMediaViewer;
            if (!viewer) {
                viewer = this.createReviewMediaViewer(container);
                if (!viewer) {
                    return;
                }
                (container as any)._reviewMediaViewer = viewer;
            }

            viewer.view(index);
        });
    }

    private createReviewMediaViewer(container: HTMLElement): any | null {
        const ViewerConstructor = (window as any).Viewer;
        if (typeof ViewerConstructor === 'undefined') {
            return null;
        }

        const images = container.querySelectorAll('img');
        if (images.length === 0) {
            return null;
        }

        try {
            const hasMultiple = images.length > 1;
            return new ViewerConstructor(container, {
                navbar: hasMultiple,
                title: false,
                tooltip: true,
                movable: true,
                zoomable: true,
                zoomOnWheel: true,
                zoomOnTouch: true,
                slideOnTouch: hasMultiple,
                transition: true,
                fullscreen: true,
                keyboard: true,
                toolbar: {
                    zoomIn: 1,
                    zoomOut: 1,
                    oneToOne: 1,
                    reset: 1,
                    prev: hasMultiple ? 1 : 0,
                    play: 0,
                    next: hasMultiple ? 1 : 0,
                    rotateLeft: 0,
                    rotateRight: 0,
                    flipHorizontal: 0,
                    flipVertical: 0,
                },
            });
        } catch (error) {
            console.error('Failed to initialize review media viewer:', error);
            return null;
        }
    }

    private formatReviewDate(value?: string): string {
        if (!value) {
            return '';
        }

        const date = new Date(value);
        if (Number.isNaN(date.getTime())) {
            return '';
        }

        return date.toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
        });
    }

    private renderStarsHtml(rating: number): string {
        const fullStars = Math.min(5, Math.max(0, Math.round(rating)));
        let html = '';

        for (let i = 0; i < 5; i++) {
            const isFilled = i < fullStars;
            html += `<svg class="product-reviews-star${isFilled ? '' : ' product-reviews-star--empty'} product-reviews-star--lg" viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR_PATH}" /></svg>`;
        }

        return html;
    }
}

export function initCustomerReviews(): void {
    new CustomerReviewsManager();
}
