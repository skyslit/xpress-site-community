const UNITS = [
    { key: 'hours', label: 'Hours', compactLabel: 'hrs' },
    { key: 'minutes', label: 'Mins', compactLabel: 'min' },
    { key: 'seconds', label: 'Secs', compactLabel: 's' },
] as const;

function padTwo(value: number): string {
    return String(value).padStart(2, '0');
}

function parseEndMs(value: string | null): number | null {
    if (!value) return null;
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? null : ms;
}

export class CountdownTimer extends HTMLElement {
    static get observedAttributes(): string[] {
        return ['end-date', 'compact'];
    }

    private timerId: number | null = null;
    private expired = false;
    private valueEls: Partial<Record<(typeof UNITS)[number]['key'], HTMLElement | null>> = {};

    get endDate(): string {
        return this.getAttribute('end-date') || '';
    }

    set endDate(value: string) {
        if (value) this.setAttribute('end-date', value);
        else this.removeAttribute('end-date');
    }

    connectedCallback(): void {
        if (this.isExpired()) {
            this.hide();
            return;
        }
        this.render();
        this.start();
    }

    disconnectedCallback(): void {
        this.stop();
    }

    attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void {
        if (name !== 'end-date' || oldValue === newValue || !this.isConnected) return;
        this.render();
        this.start();
    }

    private isExpired(): boolean {
        const endMs = parseEndMs(this.endDate);
        return !!endMs && Date.now() >= endMs;
    }

    private isCompact(): boolean {
        return this.hasAttribute('compact');
    }

    private render(): void {
        const compact = this.isCompact();
        this.setAttribute('role', 'timer');
        this.innerHTML = UNITS.map((unit, index) => {
            const sep = compact && index > 0 ? '<span class="countdown-timer__sep">:</span>' : '';
            const label = compact ? unit.compactLabel : unit.label;
            return `${sep}<div class="countdown-timer__unit" data-countdown-unit="${unit.key}">
                    <span class="countdown-timer__value">00</span>
                    <span class="countdown-timer__label">${label}</span>
                </div>`;
        }).join('');

        this.valueEls = {};
        for (const unit of UNITS) {
            this.valueEls[unit.key] = this.querySelector(
                `[data-countdown-unit="${unit.key}"] .countdown-timer__value`
            );
        }
    }

    private start(): void {
        this.stop();
        this.expired = false;

        if (this.isExpired()) {
            this.hide();
            return;
        }

        this.tick();
        if (this.expired) return;
        this.timerId = window.setInterval(() => this.tick(), 1000);
    }

    private stop(): void {
        if (this.timerId === null) return;
        window.clearInterval(this.timerId);
        this.timerId = null;
    }

    private tick(): void {
        const endMs = parseEndMs(this.endDate);
        const remain = endMs ? Math.max(0, endMs - Date.now()) : 0;
        const totalSeconds = Math.floor(remain / 1000);

        this.setUnit('hours', Math.floor(totalSeconds / 3600));
        this.setUnit('minutes', Math.floor((totalSeconds % 3600) / 60));
        this.setUnit('seconds', totalSeconds % 60);

        if (endMs && remain <= 0) {
            this.expired = true;
            this.stop();
            this.hide();
            this.dispatchEvent(new CustomEvent('countdown-ended', { bubbles: true }));
        }
    }

    private setUnit(key: (typeof UNITS)[number]['key'], value: number): void {
        const el = this.valueEls[key];
        if (!el) return;
        if (this.isCompact() && key === 'hours') {
            el.textContent = String(value);
            const label = this.querySelector('[data-countdown-unit="hours"] .countdown-timer__label');
            if (label) label.textContent = value <= 1 ? 'hr' : 'hrs';
            return;
        }
        el.textContent = padTwo(value);
    }

    private hide(): void {
        const row = this.closest('[data-dispatch-timer-row]') as HTMLElement | null;
        const target = row || this;
        target.style.display = 'none';
        target.setAttribute('aria-hidden', 'true');
    }
}

if (typeof customElements !== 'undefined' && !customElements.get('countdown-timer')) {
    customElements.define('countdown-timer', CountdownTimer);
}
