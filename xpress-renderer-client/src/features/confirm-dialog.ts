/**
 * Confirmation dialog rendered from the client bundle (no EJS).
 *
 * Same visual language as the combo offer modal: backdrop, centered panel on desktop, bottom sheet on
 * mobile, colors from the template CSS variables so it works in both the default and dark templates.
 * Optional `items` render a compact list (photo, name, detail) under the message.
 */

export type ConfirmDialogItem = {
    name: string;
    detail?: string;
    imageUrl?: string | null;
};

export type ConfirmDialogOptions = {
    title: string;
    message?: string;
    items?: ConfirmDialogItem[];
    confirmLabel?: string;
    cancelLabel?: string;
    /** Red confirm button for destructive actions. Default true. */
    destructive?: boolean;
};

const STYLE_ID = 'confirm-dialog-styles';

function ensureStyles(): void {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
[data-confirm-dialog] { position: fixed; inset: 0; z-index: 70; display: flex; align-items: flex-end; justify-content: center; }
@media (min-width: 640px) { [data-confirm-dialog] { align-items: center; padding: 16px; } }
[data-confirm-dialog-backdrop] { position: absolute; inset: 0; background: rgba(0,0,0,0.5); backdrop-filter: blur(2px); }
[data-confirm-dialog-panel] { position: relative; width: 100%; max-width: 420px; max-height: 90vh; display: flex; flex-direction: column; overflow: hidden; border-radius: 16px 16px 0 0; background: var(--background, #fff); color: var(--foreground, #171717); box-shadow: 0 20px 50px rgba(0,0,0,0.3); border: 1px solid color-mix(in srgb, var(--foreground, #171717) 12%, transparent); }
@media (min-width: 640px) { [data-confirm-dialog-panel] { border-radius: 12px; } }
[data-confirm-dialog] .cd-body { padding: 20px 20px 8px; overflow-y: auto; }
[data-confirm-dialog] .cd-title { font-family: Urbanist, Inter, sans-serif; font-size: 18px; font-weight: 700; line-height: 1.3; margin: 0 0 6px; }
[data-confirm-dialog] .cd-message { font-family: Inter, sans-serif; font-size: 13px; line-height: 1.45; opacity: 0.8; margin: 0; }
[data-confirm-dialog] .cd-items { margin: 12px 0 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
[data-confirm-dialog] .cd-item { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 8px; background: color-mix(in srgb, var(--foreground, #171717) 5%, transparent); }
[data-confirm-dialog] .cd-photo { width: 40px; height: 40px; flex: 0 0 40px; border-radius: 6px; overflow: hidden; display: flex; align-items: center; justify-content: center; background: color-mix(in srgb, var(--foreground, #171717) 6%, transparent); }
[data-confirm-dialog] .cd-photo img { width: 100%; height: 100%; object-fit: cover; }
[data-confirm-dialog] .cd-photo svg { width: 18px; height: 18px; opacity: 0.4; }
[data-confirm-dialog] .cd-name { font-family: Inter, sans-serif; font-size: 13px; font-weight: 500; line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
[data-confirm-dialog] .cd-detail { font-family: Inter, sans-serif; font-size: 12px; opacity: 0.7; }
[data-confirm-dialog] .cd-actions { display: flex; gap: 10px; padding: 12px 20px 16px; }
[data-confirm-dialog] .cd-btn { flex: 1; height: 44px; border-radius: 8px; font-family: 'IBM Plex Sans', sans-serif; font-size: 14px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
[data-confirm-dialog] .cd-btn-secondary { background: transparent; color: inherit; border: 1px solid color-mix(in srgb, var(--foreground, #171717) 25%, transparent); }
[data-confirm-dialog] .cd-btn-primary { background: var(--primary, #111); color: #fff; border: 1px solid var(--primary, #111); }
[data-confirm-dialog] .cd-btn-danger { background: #DC2626; color: #fff; border: 1px solid #DC2626; }
`;
    document.head.appendChild(style);
}

const BAG_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

/** Resolves true on confirm; false on cancel, Escape, or backdrop click. */
export function confirmDialog(options: ConfirmDialogOptions): Promise<boolean> {
    ensureStyles();
    return new Promise<boolean>((resolve) => {
        const root = el('div');
        root.setAttribute('data-confirm-dialog', '');
        root.setAttribute('role', 'alertdialog');
        root.setAttribute('aria-modal', 'true');

        const previousOverflow = document.body.style.overflow;
        const finish = (value: boolean) => {
            document.removeEventListener('keydown', onKey);
            root.remove();
            document.body.style.overflow = previousOverflow;
            resolve(value);
        };
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') finish(false);
        };

        const backdrop = el('div');
        backdrop.setAttribute('data-confirm-dialog-backdrop', '');
        backdrop.addEventListener('click', () => finish(false));

        const panel = el('div');
        panel.setAttribute('data-confirm-dialog-panel', '');

        const body = el('div', 'cd-body');
        body.appendChild(el('h2', 'cd-title', options.title));
        if (options.message) body.appendChild(el('p', 'cd-message', options.message));
        if (options.items && options.items.length > 0) {
            const list = el('ul', 'cd-items');
            for (const item of options.items) {
                const li = el('li', 'cd-item');
                const photo = el('div', 'cd-photo');
                if (item.imageUrl) {
                    const img = el('img');
                    img.src = item.imageUrl;
                    img.alt = item.name;
                    photo.appendChild(img);
                } else {
                    photo.innerHTML = BAG_SVG;
                }
                const text = el('div');
                text.style.minWidth = '0';
                text.appendChild(el('div', 'cd-name', item.name));
                if (item.detail) text.appendChild(el('div', 'cd-detail', item.detail));
                li.append(photo, text);
                list.appendChild(li);
            }
            body.appendChild(list);
        }

        const actions = el('div', 'cd-actions');
        const cancel = el('button', 'cd-btn cd-btn-secondary', options.cancelLabel ?? 'Cancel');
        cancel.type = 'button';
        cancel.addEventListener('click', () => finish(false));
        const confirm = el('button', `cd-btn ${options.destructive === false ? 'cd-btn-primary' : 'cd-btn-danger'}`, options.confirmLabel ?? 'Confirm');
        confirm.type = 'button';
        confirm.addEventListener('click', () => finish(true));
        actions.append(cancel, confirm);

        panel.append(body, actions);
        root.append(backdrop, panel);
        document.body.appendChild(root);
        document.body.style.overflow = 'hidden';
        document.addEventListener('keydown', onKey);
        confirm.focus();
    });
}
