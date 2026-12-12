export function initTooltipHovers(): void {
    const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    document.querySelectorAll('[tooltip-content-trigger]').forEach((el) => {
        const trigger = el as HTMLElement;
        if ((trigger as any)._tooltipHoverWired) return;
        (trigger as any)._tooltipHoverWired = true;

        const key = trigger.getAttribute('tooltip-content-trigger');
        if (!key) return;

        const tip = trigger.querySelector(`[tooltip-content="${key}"]`) as HTMLElement | null;
        if (!tip) return;

        tip.classList.add('hidden');

        if (canHover) {
            let hideTimer: ReturnType<typeof setTimeout> | null = null;

            trigger.addEventListener('mouseenter', () => {
                if (hideTimer) clearTimeout(hideTimer);
                tip.classList.remove('hidden');
            });
            trigger.addEventListener('mouseleave', () => {
                if (hideTimer) clearTimeout(hideTimer);
                hideTimer = setTimeout(() => {
                    tip.classList.add('hidden');
                    hideTimer = null;
                }, 120);
            });
            return;
        }

        // Touch: tap trigger to toggle; ignore taps inside the tip (scroll)
        trigger.addEventListener('click', (e) => {
            if (tip.contains(e.target as Node)) return;
            e.stopPropagation();
            tip.classList.toggle('hidden');
        });

        document.addEventListener('click', (e) => {
            if (tip.classList.contains('hidden')) return;
            if (trigger.contains(e.target as Node)) return;
            tip.classList.add('hidden');
        });
    });
}
