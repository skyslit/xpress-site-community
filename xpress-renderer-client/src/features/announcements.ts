const FADE_INTERVAL_MS = 4000;
const MARQUEE_PIXELS_PER_SECOND = 20;
const MARQUEE_MIN_DURATION_SEC = 24;

const cleanups: Array<() => void> = [];

function cleanupAnnouncements(): void {
    while (cleanups.length) cleanups.pop()?.();
}

function getMarqueeContentWidth(track: HTMLElement): number {
    let width = 0;
    track.querySelectorAll<HTMLElement>(':scope > :not(.announcement-marquee-clone)').forEach((el) => {
        width += el.getBoundingClientRect().width;
    });
    return width;
}

function updateMarqueeAnimation(marquee: HTMLElement): void {
    const track = marquee.querySelector<HTMLElement>('[data-announcement-marquee-track]');
    if (!track) return;

    const contentWidth = getMarqueeContentWidth(track);
    const overflows = contentWidth > marquee.clientWidth + 1;

    marquee.classList.toggle('is-animating', overflows);
    if (!overflows) return;

    const duration = Math.max(MARQUEE_MIN_DURATION_SEC, contentWidth / MARQUEE_PIXELS_PER_SECOND);
    marquee.style.setProperty('--announcement-marquee-duration', `${duration}s`);
}

function initMarquees(): void {
    const marquees = document.querySelectorAll<HTMLElement>('.announcement-marquee');
    if (marquees.length === 0) return;

    const updateAll = () => marquees.forEach(updateMarqueeAnimation);

    updateAll();
    window.addEventListener('resize', updateAll);
    cleanups.push(() => window.removeEventListener('resize', updateAll));

    if (document.fonts?.ready) {
        void document.fonts.ready.then(updateAll);
    }
}

function initFadeRotation(container: HTMLElement): void {
    requestAnimationFrame(() => container.classList.add('is-initialized'));

    const items = container.querySelectorAll<HTMLElement>('[data-announcement-fade-item]');
    if (items.length <= 1) return;

    let activeIndex = 0;
    let intervalId: number | null = null;

    const rotate = () => {
        items[activeIndex].classList.remove('is-active');
        activeIndex = (activeIndex + 1) % items.length;
        items[activeIndex].classList.add('is-active');
    };

    const start = () => {
        if (intervalId != null) return;
        intervalId = window.setInterval(rotate, FADE_INTERVAL_MS);
    };

    const stop = () => {
        if (intervalId == null) return;
        window.clearInterval(intervalId);
        intervalId = null;
    };

    container.addEventListener('mouseenter', stop);
    container.addEventListener('mouseleave', start);
    start();

    cleanups.push(() => {
        stop();
        container.removeEventListener('mouseenter', stop);
        container.removeEventListener('mouseleave', start);
    });
}

export function initAnnouncements(): void {
    cleanupAnnouncements();
    if (!document.querySelector('[data-announcement-banner]')) return;

    initMarquees();
    document.querySelectorAll<HTMLElement>('.announcement-fade').forEach(initFadeRotation);
}
