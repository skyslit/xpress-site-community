// Footer Manager
export class FooterManager {
    constructor() {
        this.init();
    }

    private init(): void {
        // Footer is rendered via EJS server-side.
        // Client-side footer API hydration is intentionally disabled.
    }
}

// Initialize footer functionality
export function initFooter(): void {
    new FooterManager();
}
