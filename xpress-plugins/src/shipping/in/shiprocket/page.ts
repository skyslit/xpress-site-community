function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
}

function scriptJson(value: unknown): string {
    return JSON.stringify(value).replace(/</g, '\\u003c')
}

function text(value: unknown): string {
    return typeof value === 'string' ? value.trim() : ''
}

export type BookingPageModel = {
    destinationName: string
    destinationPhone: string
    destinationLines: string[]
    destinationPin: string
    weightKg: number
    weightEstimated: boolean
    cod: boolean
    codAmount: number
    savedBoxes: Array<{ id: string; name: string; lengthCm: number; breadthCm: number; heightCm: number }>
}

export function bookingPageModel(snapshot: Record<string, any>): BookingPageModel {
    const address = snapshot?.xpressOrder?.deliveryAddress || {}
    const cityState = [text(address.city), text(address.state)].filter(Boolean).join(', ')
    const lines = [text(address.address), text(address.address2), text(address.landmark), cityState, text(address.pinCode)].filter(Boolean)
    const grams = Number(snapshot?.xpressOrder?.deliveryMeta?.totalWeightGrams)
    const weightEstimated = !(grams > 0)
    const boxes = Array.isArray(snapshot?.savedBoxes) ? snapshot.savedBoxes : []
    return {
        destinationName: text(address.name),
        destinationPhone: text(address.phone),
        destinationLines: lines,
        destinationPin: text(address.pinCode) || String(address.pinCode || ''),
        weightKg: weightEstimated ? 0.5 : Math.round((grams / 1000) * 1000) / 1000,
        weightEstimated,
        cod: snapshot?.xpressOrder?.paymentMethod?.type === 'cod',
        codAmount: Number(snapshot?.xpressOrder?.pricing?.payOnDeliveryAmount) || 0,
        savedBoxes: boxes.map((box: any) => ({
            id: String(box.id || box._id || ''),
            name: text(box.name) || 'Custom box',
            lengthCm: Number(box.lengthCm),
            breadthCm: Number(box.breadthCm),
            heightCm: Number(box.heightCm),
        })).filter((box) => box.id && box.lengthCm > 0 && box.breadthCm > 0 && box.heightCm > 0),
    }
}

const ICONS: Record<string, string> = {
    truck: '<path d="M3 6.5h11v9.5H3z"/><path d="M14 9.5h3.8l3.2 3.3v3.2h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    store: '<path d="M4.5 10.5V20h15v-9.5"/><path d="M3 10.5 5 4h14l2 6.5z"/><path d="M10 20v-5h4v5"/>',
    check: '<path d="M5 12.5 9.2 16.7 19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    chevronLeft: '<path d="m15 5-7 7 7 7"/>',
    chevronRight: '<path d="m9 5 7 7-7 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V13M12 16.5v.01"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
    wallet: '<path d="M4 7.5h15a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a2 2 0 0 1 2-2h11"/><path d="M16 14h.01"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    eyeOff: '<path d="M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.6 3.4M6.5 7.1C3.9 8.8 2.5 12 2.5 12S6 18.5 12 18.5c1.7 0 3.2-.5 4.4-1.2"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5v.01"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5v6h-6"/>',
    cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M7 9.5v5M17 9.5v5"/>',
    card: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18"/><path d="M7 15h4"/>',
}

function icon(name: string, size = 20): string {
    const fill = name === 'star' ? ' fill' : ''
    return `<svg class="i${fill}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`
}

const STYLES = `
    :root {
      --bg: #f3f4f7; --surface: #fff; --ink: #0f172a; --ink-2: #475569; --ink-3: #8a94a6;
      --line: #e3e6ec; --line-2: #eef0f4; --soft: #f6f7fa;
      --brand: #216ade; --brand-ink: #1a55b3; --brand-soft: #edf3fe; --brand-ring: rgba(33, 106, 222, .16);
      --ok: #16a34a; --ok-soft: #e9f9ef; --warn: #b45309; --warn-soft: #fff6e9; --warn-line: #fadcb0;
      --danger: #b42318; --danger-soft: #fef3f2; --danger-line: #fecdca;
      --radius: 18px; --shadow: 0 1px 2px rgba(15, 23, 42, .04), 0 6px 20px rgba(15, 23, 42, .05);
    }
    * { box-sizing: border-box; }
    html { -webkit-text-size-adjust: 100%; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif; background: var(--bg); color: var(--ink); -webkit-font-smoothing: antialiased; -webkit-tap-highlight-color: transparent; }
    body.locked { overflow: hidden; }
    main { max-width: 520px; margin: 0 auto; padding: 16px 16px calc(112px + env(safe-area-inset-bottom)); }
    main.simple { padding-bottom: 40px; }
    h1 { font-size: 22px; line-height: 1.25; font-weight: 700; letter-spacing: -.015em; margin: 0; }
    h2 { margin: 0; }
    p { margin: 0; font-size: 15px; line-height: 1.5; color: var(--ink-2); }
    [hidden] { display: none !important; }
    button { font: inherit; color: inherit; cursor: pointer; }
    button:disabled { cursor: default; }
    .i { flex: none; display: block; }
    .i.fill { fill: currentColor; stroke: none; }
    .stack { display: flex; flex-direction: column; gap: 12px; }

    .topbar { display: flex; align-items: center; gap: 12px; padding: 2px 0 18px; }
    .brand-mark { width: 40px; height: 40px; border-radius: 12px; background: linear-gradient(145deg, #3b82f6, var(--brand)); color: #fff; display: grid; place-items: center; flex: none; box-shadow: 0 6px 14px rgba(33, 106, 222, .28); }
    .brand-mark.lg { width: 56px; height: 56px; border-radius: 16px; }
    .topbar-text { flex: 1; min-width: 0; }
    .topbar-title { font-size: 17px; font-weight: 700; letter-spacing: -.01em; }
    .topbar-sub { font-size: 13px; color: var(--ink-3); margin-top: 1px; }
    .icon-btn { width: 40px; height: 40px; border-radius: 12px; border: 1px solid var(--line); background: var(--surface); color: var(--ink); display: grid; place-items: center; padding: 0; flex: none; transition: background .15s; }
    .icon-btn:hover:not(:disabled) { background: var(--soft); }
    .icon-btn.plain { border: 0; background: var(--soft); width: 34px; height: 34px; border-radius: 50%; color: var(--ink-2); }

    .stepper { display: flex; align-items: center; gap: 8px; margin: 0 0 20px; padding: 0; list-style: none; }
    .stepper .step { display: flex; align-items: center; gap: 7px; font-size: 13px; font-weight: 600; color: var(--ink-3); flex: none; }
    .stepper .dot { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 700; background: var(--surface); border: 1.5px solid var(--line); color: var(--ink-3); transition: all .2s; }
    .stepper .current { color: var(--ink); }
    .stepper .current .dot { background: var(--brand); border-color: var(--brand); color: #fff; box-shadow: 0 0 0 4px var(--brand-ring); }
    .stepper .done { color: var(--ink-2); }
    .stepper .done .dot { background: var(--brand-soft); border-color: transparent; color: var(--brand); }
    .stepper .bar { flex: 1; height: 2px; min-width: 12px; background: var(--line); border-radius: 2px; }
    .stepper .bar.done { background: var(--brand); }

    .intro { margin: 0 0 16px; }
    .intro p { margin-top: 4px; }
    .card { background: var(--surface); border-radius: var(--radius); box-shadow: var(--shadow); border: 1px solid var(--line-2); padding: 16px; }
    .section-label { font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--ink-3); margin: 0 0 12px; }

    .card.route { padding: 6px; }
    .stop { display: flex; gap: 12px; align-items: flex-start; width: 100%; text-align: left; background: none; border: 0; padding: 10px; border-radius: 13px; color: var(--ink); }
    .stop.tappable { transition: background .15s; }
    .stop.tappable:hover:not(:disabled) { background: var(--soft); }
    .stop.tappable > .i { align-self: center; color: var(--ink-3); }
    .ico { width: 36px; height: 36px; border-radius: 11px; display: grid; place-items: center; flex: none; background: var(--soft); color: var(--ink-2); }
    .ico.from { background: var(--brand-soft); color: var(--brand); }
    .ico.to { background: var(--ok-soft); color: var(--ok); }
    .body { flex: 1; min-width: 0; display: block; }
    .kicker { display: block; font-size: 12px; font-weight: 600; color: var(--ink-3); }
    .title { display: block; font-size: 15px; font-weight: 600; color: var(--ink); margin-top: 1px; overflow-wrap: anywhere; }
    .detail { display: block; font-size: 13px; color: var(--ink-2); line-height: 1.45; margin-top: 2px; overflow-wrap: anywhere; }
    .route-line { margin: -8px 0 -8px 27px; height: 22px; border-left: 2px dashed #d3d8e1; }
    .change { flex: none; align-self: center; font-size: 13px; font-weight: 600; color: var(--brand); background: var(--brand-soft); border-radius: 99px; padding: 6px 12px; }

    .select-row { display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; background: var(--soft); border: 1px solid var(--line-2); border-radius: 14px; padding: 12px; transition: border-color .15s; }
    .select-row:hover:not(:disabled) { border-color: var(--line); }
    .select-row .ico { background: var(--surface); color: var(--brand); box-shadow: 0 1px 2px rgba(15, 23, 42, .06); }

    .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 12px; }
    .stat { background: var(--soft); border-radius: 12px; padding: 10px 12px; min-width: 0; }
    .stat span { display: block; font-size: 12px; color: var(--ink-3); font-weight: 600; white-space: nowrap; }
    .stat strong, .weight-field input { display: block; font-size: 16px; font-weight: 700; margin-top: 2px; font-variant-numeric: tabular-nums; }
    .stat strong { white-space: nowrap; }
    .weight-field { display: flex; align-items: baseline; gap: 4px; margin-top: 2px; }
    .weight-field input { width: 100%; min-width: 0; margin: 0; padding: 0; border: 0; border-radius: 0; background: transparent; color: inherit; font: inherit; font-size: 16px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .weight-field input:focus { outline: none; }
    .weight-field em { flex: none; font-style: normal; font-size: 12px; font-weight: 700; color: var(--ink-3); }
    .stat:focus-within { box-shadow: inset 0 0 0 1.5px var(--brand); }
    .stat.hl { background: var(--brand-soft); }
    .stat.hl span { color: var(--brand); }
    .stat.hl strong { color: var(--brand-ink); }
    .hint { font-size: 12.5px; color: var(--ink-3); margin-top: 10px; line-height: 1.5; }

    .pay-card { border-radius: 14px; padding: 14px; border: 1px solid; }
    .pay-card.cod { background: var(--warn-soft); border-color: var(--warn-line); }
    .pay-card.prepaid { background: var(--brand-soft); border-color: #d7e4fb; }
    .pay-row { display: flex; align-items: flex-start; gap: 12px; }
    .pay-badge { width: 28px; height: 28px; border-radius: 8px; display: grid; place-items: center; flex: none; }
    .pay-card.cod .pay-badge { background: var(--warn); color: #fff; }
    .pay-card.prepaid .pay-badge { background: #fff; color: var(--brand); box-shadow: 0 1px 2px rgba(15, 23, 42, .06); }
    .pay-label { display: block; font-size: 15px; font-weight: 700; color: var(--ink); }
    .pay-hint { display: block; font-size: 13px; line-height: 1.45; margin-top: 2px; }
    .pay-card.cod .pay-hint { color: #92400e; }
    .pay-card.prepaid .pay-hint { color: var(--brand-ink); }
    .pay-amount { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 12px; padding: 10px 12px; border-radius: 12px; background: rgba(255, 255, 255, .72); border: 1px solid var(--warn-line); }
    .pay-amount-copy { display: inline-flex; align-items: center; gap: 8px; color: var(--warn); font-size: 13px; font-weight: 600; min-width: 0; }
    .pay-amount-value { font-size: 16px; font-weight: 700; color: var(--warn); font-variant-numeric: tabular-nums; flex: none; }

    .tag { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 700; border-radius: 99px; padding: 3px 8px; line-height: 1.25; vertical-align: 2px; white-space: nowrap; }
    .tag.ok { background: var(--ok-soft); color: var(--ok); }
    .tag.warn { background: var(--warn-soft); color: var(--warn); }
    .tag.brand { background: var(--brand-soft); color: var(--brand); }
    .tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }

    .banner { display: flex; gap: 10px; align-items: flex-start; background: var(--danger-soft); border: 1px solid var(--danger-line); color: var(--danger); border-radius: 14px; padding: 12px 14px; font-size: 14px; line-height: 1.45; margin: 0 0 16px; }
    .banner p { color: inherit; font-size: inherit; }
    .banner .i { margin-top: 1px; }
    .banner.warn { background: var(--warn-soft); border-color: var(--warn-line); color: var(--warn); margin: 0; }
    .sheet .banner { margin: 0; }
    #box-create .banner { flex: none; }

    .options { display: flex; flex-direction: column; gap: 10px; }
    .option { display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; background: var(--surface); border: 1.5px solid var(--line); border-radius: 16px; padding: 14px; color: var(--ink); transition: border-color .15s, box-shadow .15s, background .15s; }
    .option:hover:not(:disabled) { border-color: #c5d0e2; }
    .option.selected { border-color: var(--brand); background: #fbfcff; box-shadow: 0 0 0 4px var(--brand-ring); }
    .radio { width: 20px; height: 20px; border-radius: 50%; border: 2px solid #c7cfdb; flex: none; display: grid; place-items: center; transition: border-color .15s; }
    .option.selected .radio { border-color: var(--brand); }
    .option.selected .radio::after { content: ''; width: 10px; height: 10px; border-radius: 50%; background: var(--brand); }
    .meta { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-top: 5px; font-size: 13px; color: var(--ink-2); }
    .meta span { display: inline-flex; align-items: center; gap: 4px; }
    .meta .star { color: #f59e0b; }
    .price { font-size: 17px; font-weight: 700; font-variant-numeric: tabular-nums; flex: none; color: var(--ink); }

    .tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .tile { position: relative; text-align: left; background: var(--surface); border: 1.5px solid var(--line); border-radius: 16px; padding: 14px; display: flex; flex-direction: column; gap: 12px; color: var(--ink); min-width: 0; transition: border-color .15s, box-shadow .15s; }
    .tile:hover:not(:disabled) { border-color: #c5d0e2; }
    .tile .ico { width: 40px; height: 40px; }
    .tile.selected { border-color: var(--brand); background: #fbfcff; box-shadow: 0 0 0 4px var(--brand-ring); }
    .tile.selected .ico { background: var(--brand-soft); color: var(--brand); }
    .tile strong { display: block; font-size: 15px; overflow-wrap: anywhere; }
    .tile small { display: block; font-size: 12.5px; color: var(--ink-2); margin-top: 2px; }
    .tile small.muted { color: var(--ink-3); }
    .tick { position: absolute; top: 10px; right: 10px; width: 22px; height: 22px; border-radius: 50%; background: var(--brand); color: #fff; display: grid; place-items: center; }

    .btn { appearance: none; border: 0; border-radius: 14px; padding: 15px 18px; font-size: 16px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; gap: 8px; width: 100%; transition: transform .08s, background .15s, box-shadow .15s; }
    .btn:active:not(:disabled) { transform: scale(.985); }
    .btn-primary { background: var(--brand); color: #fff; box-shadow: 0 6px 16px rgba(33, 106, 222, .26); }
    .btn-primary:hover:not(:disabled) { background: var(--brand-ink); }
    .btn-primary:disabled { background: #98b7ec; box-shadow: none; }
    .btn-secondary { background: var(--surface); color: var(--ink); border: 1px solid var(--line); }
    .btn-secondary:hover:not(:disabled) { background: var(--soft); }
    .btn-dashed { background: transparent; color: var(--brand); border: 1.5px dashed #b6cbf0; padding: 13px 16px; font-size: 15px; }
    .btn-dashed:hover:not(:disabled) { background: var(--brand-soft); }
    .spinner { width: 18px; height: 18px; border: 2px solid rgba(255, 255, 255, .45); border-top-color: #fff; border-radius: 50%; display: inline-block; flex: none; animation: spin .7s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }

    .footer { position: fixed; left: 0; right: 0; bottom: 0; z-index: 20; background: rgba(255, 255, 255, .92); -webkit-backdrop-filter: saturate(1.4) blur(14px); backdrop-filter: saturate(1.4) blur(14px); border-top: 1px solid var(--line-2); padding: 12px 16px calc(12px + env(safe-area-inset-bottom)); }
    .footer-inner { max-width: 488px; margin: 0 auto; display: flex; align-items: center; gap: 16px; }
    .footer-sum { flex: none; }
    .footer-sum span { display: block; font-size: 12px; color: var(--ink-3); font-weight: 600; }
    .footer-sum strong { display: block; font-size: 19px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .footer .btn { flex: 1; }

    .field { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 600; color: var(--ink-2); min-width: 0; }
    .input { font: inherit; font-size: 16px; font-weight: 400; color: var(--ink); padding: 12px 14px; border: 1.5px solid var(--line); border-radius: 12px; background: var(--surface); width: 100%; outline: none; transition: border-color .15s, box-shadow .15s; }
    .input:focus { border-color: var(--brand); box-shadow: 0 0 0 4px var(--brand-ring); }
    .input::placeholder { color: #a9b2c1; }
    .input[readonly] { background: var(--soft); color: var(--ink-2); }
    .affix { position: relative; display: block; }
    .affix .input { padding-right: 40px; }
    .affix .suffix { position: absolute; right: 12px; top: 50%; transform: translateY(-50%); font-size: 13px; color: var(--ink-3); font-weight: 500; pointer-events: none; }
    .affix .toggle { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); background: none; border: 0; color: var(--ink-3); padding: 10px; border-radius: 10px; }
    .affix .toggle:hover { color: var(--ink-2); }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .preview { display: flex; align-items: center; gap: 8px; background: var(--soft); border-radius: 12px; padding: 10px 12px; font-size: 13px; color: var(--ink-2); }
    .preview strong { color: var(--ink); }

    .sheet-backdrop { position: fixed; inset: 0; z-index: 30; background: rgba(15, 23, 42, .45); display: flex; align-items: flex-end; justify-content: center; }
    .sheet { background: var(--surface); width: min(520px, 100%); max-height: 88dvh; overflow: auto; overscroll-behavior: contain; border-radius: 22px 22px 0 0; padding: 8px 16px calc(20px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 14px; }
    .sheet::before { content: ''; width: 36px; height: 4px; border-radius: 4px; background: #d6dbe4; align-self: center; flex: none; margin-top: 2px; }
    .sheet-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex: none; }
    .sheet-head h2 { font-size: 18px; font-weight: 700; letter-spacing: -.01em; }
    #box-create .sheet { height: 90dvh; overflow: hidden; padding-bottom: 0; }
    #box-create .sheet-body { flex: 1 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain; display: flex; flex-direction: column; gap: 12px; }
    #box-create .sheet-actions { flex: none; padding: 8px 0 calc(16px + env(safe-area-inset-bottom)); background: var(--surface); }
    .sheet-backdrop.enter { animation: fade .2s ease-out; }
    .sheet-backdrop.enter .sheet { animation: rise .28s cubic-bezier(.2, .8, .2, 1); }
    @keyframes fade { from { opacity: 0; } }
    @keyframes rise { from { transform: translateY(48px); opacity: .5; } }
    @media (min-width: 600px) {
      .sheet-backdrop { align-items: center; padding: 24px; }
      .sheet { border-radius: 22px; padding-bottom: 20px; }
      #box-create .sheet { height: auto; max-height: min(90dvh, 720px); padding-bottom: 0; }
      #box-create .sheet-actions { padding-bottom: 20px; }
      .sheet::before { display: none; }
    }

    .summary { padding: 4px 16px; }
    .summary-row { display: flex; gap: 12px; padding: 14px 0; border-top: 1px solid var(--line-2); }
    .summary-row:first-child { border-top: 0; }
    .total { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding: 16px 0 14px; border-top: 1px dashed #d3d8e1; }
    .total span { font-size: 14px; color: var(--ink-2); font-weight: 600; }
    .total strong { font-size: 26px; font-weight: 800; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
    .note { display: flex; gap: 8px; align-items: center; font-size: 13px; color: var(--ink-3); margin-top: 14px; justify-content: center; }

    .empty-state { text-align: center; padding: 32px 20px; display: flex; flex-direction: column; align-items: center; gap: 8px; }
    .empty-state .ico { width: 52px; height: 52px; border-radius: 16px; margin-bottom: 6px; }
    .empty-state h2 { font-size: 17px; font-weight: 700; }
    .empty-state .btn { margin-top: 12px; width: auto; padding: 12px 20px; }

    .success { text-align: center; padding: 36px 20px 24px; }
    .check { width: 72px; height: 72px; border-radius: 50%; background: var(--ok); color: #fff; display: grid; place-items: center; margin: 0 auto 20px; box-shadow: 0 0 0 10px var(--ok-soft); animation: pop .45s cubic-bezier(.2, 1.4, .4, 1); }
    .check path { stroke-dasharray: 22; stroke-dashoffset: 22; animation: draw .35s .2s ease-out forwards; }
    .success h1 { margin-bottom: 8px; }
    .success .summary { padding: 0; margin-top: 22px; text-align: left; border-top: 1px solid var(--line-2); }
    .status-mark { width: 56px; height: 56px; border-radius: 50%; display: grid; place-items: center; margin: 0 auto 16px; }
    .status-mark.error { background: var(--danger-soft); color: var(--danger); }
    .status-mark.info { background: var(--brand-soft); color: var(--brand); }
    @keyframes pop { from { transform: scale(.6); opacity: 0; } }
    @keyframes draw { to { stroke-dashoffset: 0; } }

    .skel { background: linear-gradient(90deg, #eceff4 0%, #f7f8fb 50%, #eceff4 100%); background-size: 200% 100%; animation: shimmer 1.2s infinite linear; border-radius: 10px; }
    @keyframes shimmer { to { background-position: -200% 0; } }
    .skel-row { display: flex; gap: 12px; align-items: center; padding: 10px; }
    .skel-lines { flex: 1; display: flex; flex-direction: column; gap: 8px; }

    .hero { text-align: center; padding: 20px 8px 22px; }
    .hero .brand-mark { margin: 0 auto 16px; }
    .hero p { margin-top: 6px; }
    .perms { list-style: none; margin: 0 0 18px; padding: 12px 14px; background: var(--soft); border-radius: 14px; display: flex; flex-direction: column; gap: 8px; }
    .perms-title { font-size: 13px; font-weight: 600; color: var(--ink-2); }
    .perms-list { display: flex; flex-wrap: wrap; gap: 6px; }
    .perms-list .tag { font-size: 12px; padding: 4px 10px; }
    .pending { text-align: center; color: var(--brand); font-size: 14px; font-weight: 600; }
    .foot-note { display: flex; gap: 8px; align-items: flex-start; justify-content: center; font-size: 13px; color: var(--ink-3); margin-top: 16px; text-align: left; line-height: 1.45; }
    .foot-note .i { margin-top: 1px; }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; }
      .check path { stroke-dashoffset: 0; }
    }
`

function layout(title: string, body: string, mainClass = ''): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="theme-color" content="#f3f4f7" />
  <title>${escapeHtml(title)}</title>
  <style>${STYLES}</style>
</head>
<body><main${mainClass ? ` class="${mainClass}"` : ''}>${body}</main></body>
</html>`
}

const successMark = `<div class="check" aria-hidden="true">
  <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 9.2 16.7 19 7.5"/></svg>
</div>`

export function renderMessage(title: string, body: string, tone: 'error' | 'success' | 'info' = 'error'): string {
    const mark = tone === 'success'
        ? successMark
        : `<div class="status-mark ${tone}">${icon(tone === 'error' ? 'alert' : 'info', 28)}</div>`
    return layout(title, `<section class="card ${tone === 'success' ? 'success' : 'empty-state'}">
  ${mark}
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(body)}</p>
</section>`, 'simple')
}

export function renderConnected(): string {
    return layout('Shiprocket connected', `<section class="card success">
  ${successMark}
  <h1>Shiprocket is connected</h1>
  <p>You can close this page and schedule a pickup from any confirmed order.</p>
  <script>
    const message = { type: 'xpress-shipment', status: 'connected' };
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
    if (window.parent !== window) window.parent.postMessage(message, '*');
  </script>
</section>`, 'simple')
}

export function renderConnectForm(input: {
    siteId: string
    ts: string
    verify: string
    email: string
    error: string | null
}): string {
    const action = escapeHtml(`/shipping/in/shiprocket/connect?siteId=${encodeURIComponent(input.siteId)}&ts=${encodeURIComponent(input.ts)}&verify=${encodeURIComponent(input.verify)}`)
    const error = input.error
        ? `<div class="banner" role="alert">${icon('alert', 18)}<p>${escapeHtml(input.error)}</p></div>`
        : ''
    return layout('Connect Shiprocket', `<header class="hero">
  <div class="brand-mark lg">${icon('truck', 28)}</div>
  <h1>Connect Shiprocket</h1>
  <p>Book couriers, print labels and schedule pickups right from your orders.</p>
</header>
<section class="card">
  <div class="perms">
    <span class="perms-title">Sign in with a Shiprocket API user that has access to</span>
    <span class="perms-list">
      <span class="tag brand">${icon('check', 12)}Orders</span>
      <span class="tag brand">${icon('check', 12)}Settings</span>
      <span class="tag brand">${icon('check', 12)}Courier</span>
    </span>
  </div>
  <form id="connect-form" class="stack" method="post" action="${action}">
    ${error}
    <label class="field">API user email
      <input class="input" name="email" type="email" autocomplete="username" placeholder="api-user@yourstore.com" value="${escapeHtml(input.email)}" />
    </label>
    <label class="field">Password
      <span class="affix">
        <input class="input" id="password" name="password" type="password" autocomplete="current-password" placeholder="API user password" />
        <button type="button" class="toggle" id="toggle-password" aria-label="Show password">${icon('eye', 20)}</button>
      </span>
    </label>
    <button id="connect-button" class="btn btn-primary" type="submit">
      <span class="spinner" hidden></span>
      <span class="label">Connect Shiprocket</span>
    </button>
    <p id="connect-pending" class="pending" hidden>Checking your Shiprocket account…</p>
  </form>
</section>
<p class="foot-note">${icon('info', 16)}<span>No API user yet? Create one in Shiprocket under Settings → API. Your main login won’t work here.</span></p>
<script>
  const icons = ${scriptJson({ eye: icon('eye', 20), eyeOff: icon('eyeOff', 20) })};
  const form = document.getElementById('connect-form');
  const button = document.getElementById('connect-button');
  const pending = document.getElementById('connect-pending');
  const password = document.getElementById('password');
  const toggle = document.getElementById('toggle-password');
  toggle.addEventListener('click', () => {
    const show = password.type === 'password';
    password.type = show ? 'text' : 'password';
    toggle.innerHTML = show ? icons.eyeOff : icons.eye;
    toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });
  let submitting = false;
  form.addEventListener('submit', (event) => {
    if (submitting) {
      event.preventDefault();
      return;
    }
    const email = form.elements.email.value.trim();
    const pass = form.elements.password.value;
    if (!email || !pass) return;
    event.preventDefault();
    submitting = true;
    button.disabled = true;
    button.querySelector('.label').textContent = 'Connecting...';
    button.querySelector('.spinner').hidden = false;
    pending.hidden = false;
    toggle.disabled = true;
    for (const field of form.querySelectorAll('input')) field.readOnly = true;
    requestAnimationFrame(() => form.submit());
  });
</script>`, 'simple')
}

function loadingSkeleton(): string {
    const row = `<div class="skel-row"><div class="skel" style="width:36px;height:36px;border-radius:11px"></div><div class="skel-lines"><div class="skel" style="width:30%;height:10px"></div><div class="skel" style="width:70%;height:12px"></div></div></div>`
    return `<header class="topbar"><div class="brand-mark">${icon('truck', 22)}</div><div class="topbar-text"><div class="topbar-title">Schedule pickup</div><div class="topbar-sub">Shipping with Shiprocket</div></div></header>
  <div class="stack" aria-busy="true" aria-label="Loading pickup locations">
    <div class="skel" style="height:24px;width:60%;margin-bottom:8px"></div>
    <section class="card route">${row}${row}</section>
    <section class="card"><div class="skel" style="height:62px;border-radius:14px"></div><div class="stats"><div class="skel" style="height:54px"></div><div class="skel" style="height:54px"></div><div class="skel" style="height:54px"></div></div></section>
  </div>`
}

export function renderBookingPage(query: string, model: BookingPageModel): string {
    return layout('Schedule pickup', `<div id="booking">
  <div id="app">${loadingSkeleton()}</div>
</div>
<script>
  const sessionQuery = ${scriptJson(query)};
  const model = ${scriptJson(model)};
  const icons = ${scriptJson(ICONS)};
  const successMark = ${scriptJson(successMark)};
  const predefined = [
    { id: 'small', name: 'Small', lengthCm: 20, breadthCm: 15, heightCm: 10 },
    { id: 'medium', name: 'Medium', lengthCm: 30, breadthCm: 25, heightCm: 15 },
    { id: 'large', name: 'Large', lengthCm: 45, breadthCm: 35, heightCm: 25 },
  ];
  const booking = document.getElementById('booking');
  const app = document.getElementById('app');
  const state = {
    step: 1,
    locations: [],
    pickupLocationId: '',
    boxKey: 'small',
    pickerOpen: false,
    customOpen: false,
    pickerError: '',
    custom: { name: '', lengthCm: '', breadthCm: '', heightCm: '' },
    pickupPickerOpen: false,
    pickupCreateOpen: false,
    pickupError: '',
    pickupDraft: {},
    actualInput: formatKg(model.weightKg),
    rates: [],
    courierId: '',
    busy: false,
    error: '',
  };
  let shownModal = '';
  let shownStep = 1;
  let shownError = '';
  let viewportBound = false;

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }

  function icon(name, size) {
    const s = size || 20;
    return '<svg class="i' + (name === 'star' ? ' fill' : '') + '" viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (icons[name] || '') + '</svg>';
  }

  function disabled() {
    return state.busy ? ' disabled' : '';
  }

  function notifyDone() {
    const message = { type: 'xpress-shipment', status: 'done' };
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
    if (window.parent !== window) window.parent.postMessage(message, '*');
  }

  async function request(path, options) {
    const response = await fetch(path + '?' + sessionQuery, {
      method: options?.method || 'GET',
      headers: options?.body ? { 'Content-Type': 'application/json' } : undefined,
      body: options?.body ? JSON.stringify(options.body) : undefined,
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || 'Request failed');
    return body;
  }

  function formatKg(kg) {
    return String(Math.round(Number(kg) * 1000) / 1000);
  }

  function displayKg(kg) {
    return formatKg(kg) + ' kg';
  }

  function volumetricKg(box) {
    return (Number(box.lengthCm) * Number(box.breadthCm) * Number(box.heightCm)) / 5000;
  }

  function boxChoices() {
    return predefined.concat(model.savedBoxes || []);
  }

  function selectedBox() {
    return boxChoices().find((box) => box.id === state.boxKey) || predefined[0];
  }

  function parsedActualKg() {
    const value = Number(String(state.actualInput).trim());
    return Number.isFinite(value) ? value : null;
  }

  function actualKg() {
    const value = parsedActualKg();
    return value != null && value >= 0 ? value : 0;
  }

  function weightEdited() {
    return String(state.actualInput).trim() !== formatKg(model.weightKg);
  }

  function weightHint() {
    const assumed = model.weightEstimated && !weightEdited() ? 'This order has no weight, so 0.5 kg is assumed. ' : '';
    return assumed + 'Couriers charge the higher of actual and volumetric weight (L × B × H ÷ 5000).';
  }

  function chargeableKg(box) {
    return Math.max(actualKg(), volumetricKg(box));
  }

  function selectedCourier() {
    return state.rates.find((rate) => String(rate.courier_company_id) === String(state.courierId)) || null;
  }

  function selectedLocation() {
    return state.locations.find((location) => String(location.id) === String(state.pickupLocationId)) || null;
  }

  function money(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return '';
    return '₹' + amount.toLocaleString('en-IN', { minimumFractionDigits: amount % 1 ? 2 : 0, maximumFractionDigits: 2 });
  }

  function boxDimensions(box) {
    return box.lengthCm + ' × ' + box.breadthCm + ' × ' + box.heightCm + ' cm';
  }

  function boxIconSize(box) {
    const volume = Number(box.lengthCm) * Number(box.breadthCm) * Number(box.heightCm);
    return volume < 4000 ? 16 : volume < 15000 ? 20 : 24;
  }

  function locationTitle(location) {
    return location.pickup_location || location.name || 'Pickup';
  }

  function locationAddress(location) {
    return [location.address, location.city, location.pin_code].filter(Boolean).join(', ');
  }

  function verifiedTag(location) {
    return location.phone_verified === 1
      ? '<span class="tag ok">' + icon('check', 11) + 'Verified</span>'
      : '<span class="tag warn">Not verified</span>';
  }

  function topbar() {
    const lead = state.step > 1
      ? '<button type="button" class="icon-btn" id="back" aria-label="Back"' + disabled() + '>' + icon('chevronLeft') + '</button>'
      : '<div class="brand-mark">' + icon('truck', 22) + '</div>';
    return '<header class="topbar">' + lead + '<div class="topbar-text"><div class="topbar-title">Schedule pickup</div><div class="topbar-sub">Shipping with Shiprocket</div></div></header>';
  }

  function steps() {
    const labels = ['Parcel', 'Courier', 'Review'];
    let html = '<ol class="stepper">';
    labels.forEach((label, index) => {
      const number = index + 1;
      const className = number === state.step ? 'current' : number < state.step ? 'done' : '';
      if (index) html += '<li class="bar' + (number <= state.step ? ' done' : '') + '" aria-hidden="true"></li>';
      html += '<li class="step ' + className + '"' + (number === state.step ? ' aria-current="step"' : '') + '><span class="dot">' + (number < state.step ? icon('check', 13) : number) + '</span>' + label + '</li>';
    });
    return html + '</ol>';
  }

  function banner(message) {
    return message ? '<div class="banner" role="alert">' + icon('alert', 18) + '<p>' + escapeHtml(message) + '</p></div>' : '';
  }

  function intro(title, detail) {
    return '<div class="intro"><h1>' + escapeHtml(title) + '</h1>' + (detail ? '<p>' + detail + '</p>' : '') + '</div>';
  }

  function footer(content) {
    return '<div class="footer"><div class="footer-inner">' + content + '</div></div>';
  }

  function primaryButton(id, label, type) {
    return '<button type="' + (type || 'button') + '" class="btn btn-primary" id="' + id + '"' + disabled() + '>'
      + (state.busy ? '<span class="spinner"></span>' : '')
      + '<span>' + label + '</span></button>';
  }

  function routeCard() {
    const location = selectedLocation();
    const pickup = location
      ? '<button type="button" class="stop tappable" id="open-pickup-picker"' + disabled() + '><span class="ico from">' + icon('store') + '</span><span class="body"><span class="kicker">Pickup from</span><span class="title">'
        + escapeHtml(locationTitle(location)) + ' ' + verifiedTag(location) + '</span><span class="detail">' + escapeHtml(locationAddress(location)) + '</span></span><span class="change">Change</span></button>'
      : '<button type="button" class="stop tappable" id="open-pickup-create"' + disabled() + '><span class="ico from">' + icon('plus') + '</span><span class="body"><span class="kicker">Pickup from</span><span class="title">Add pickup location</span><span class="detail">Shiprocket needs a place to collect this parcel.</span></span>' + icon('chevronRight', 18) + '</button>';
    const lines = model.destinationLines || [];
    const deliver = '<div class="stop"><span class="ico to">' + icon('pin') + '</span><span class="body"><span class="kicker">Deliver to</span><span class="title">'
      + escapeHtml(model.destinationName || 'Customer') + '</span><span class="detail">'
      + (lines.map(escapeHtml).join(', ') || 'No delivery address on this order.')
      + (model.destinationPhone ? '<br />' + escapeHtml(model.destinationPhone) : '') + '</span></span></div>';
    const warn = location && location.phone_verified !== 1
      ? '<div class="banner warn">' + icon('alert', 18) + '<p>This pickup address isn’t verified in Shiprocket yet. Verify it there before you confirm the pickup.</p></div>'
      : '';
    return '<section class="card route">' + pickup + '<div class="route-line" aria-hidden="true"></div>' + deliver + '</section>' + warn;
  }

  function packageCard() {
    const box = selectedBox();
    const estimated = model.weightEstimated && !weightEdited();
    return '<section class="card"><h2 class="section-label">Package</h2>'
      + '<button type="button" class="select-row" id="open-box-picker"' + disabled() + '><span class="ico">' + icon('box', boxIconSize(box)) + '</span><span class="body"><span class="title">'
      + escapeHtml(box.name) + '</span><span class="detail">' + escapeHtml(boxDimensions(box)) + '</span></span><span class="change">Change</span></button>'
      + '<div class="stats">'
      + '<div class="stat"><span id="actual-label">' + (estimated ? 'Actual (est.)' : 'Actual') + '</span><label class="weight-field"><input id="actual-weight" inputmode="decimal" aria-label="Actual weight in kilograms" value="'
      + escapeHtml(state.actualInput) + '"' + disabled() + ' /><em>kg</em></label></div>'
      + '<div class="stat"><span>Volumetric</span><strong>' + displayKg(volumetricKg(box)) + '</strong></div>'
      + '<div class="stat hl"><span>Chargeable</span><strong id="chargeable-weight">' + displayKg(chargeableKg(box)) + '</strong></div>'
      + '</div>'
      + '<p class="hint" id="weight-hint">' + escapeHtml(weightHint()) + '</p>'
      + '</section>';
  }

  function paymentCard() {
    const body = model.cod
      ? '<div class="pay-card cod"><div class="pay-row"><span class="pay-badge">' + icon('check', 14) + '</span><span class="body">'
        + '<span class="pay-label">Cash on delivery</span>'
        + '<span class="pay-hint">Courier will collect payment from the customer on delivery</span>'
        + '</span></div>'
        + '<div class="pay-amount"><span class="pay-amount-copy">' + icon('cash', 16) + '<span>Collecting on delivery</span></span>'
        + '<strong class="pay-amount-value">' + escapeHtml(money(model.codAmount)) + '</strong></div></div>'
      : '<div class="pay-card prepaid"><div class="pay-row"><span class="pay-badge">' + icon('card', 14) + '</span><span class="body">'
        + '<span class="pay-label">Prepaid</span>'
        + '<span class="pay-hint">Payment has already been collected for this order</span>'
        + '</span></div></div>';
    return '<section class="card"><h2 class="section-label">Payment</h2>' + body + '</section>';
  }

  function modal(id, title, closeId, body) {
    const enter = id !== shownModal ? ' enter' : '';
    return '<div class="sheet-backdrop' + enter + '" id="' + id + '" role="dialog" aria-modal="true" aria-label="' + escapeHtml(title) + '"><div class="sheet">'
      + '<div class="sheet-head"><h2>' + escapeHtml(title) + '</h2><button type="button" class="icon-btn plain" id="' + closeId + '" aria-label="Close">' + icon('x', 18) + '</button></div>'
      + body + '</div></div>';
  }

  function boxTile(box) {
    const selected = state.boxKey === box.id;
    return '<button type="button" class="tile' + (selected ? ' selected' : '') + '" data-choice="' + escapeHtml(box.id) + '"' + disabled() + '>'
      + '<span class="ico">' + icon('box', boxIconSize(box)) + '</span>'
      + '<span><strong>' + escapeHtml(box.name) + '</strong><small>' + escapeHtml(boxDimensions(box)) + '</small><small class="muted">' + displayKg(volumetricKg(box)) + ' volumetric</small></span>'
      + (selected ? '<span class="tick">' + icon('check', 13) + '</span>' : '')
      + '</button>';
  }

  function boxPicker() {
    if (state.customOpen) return boxCreateModal();
    if (!state.pickerOpen) return '';
    return modal('box-picker', 'Choose a box', 'close-picker',
      '<div class="tiles" data-kind="box">' + boxChoices().map(boxTile).join('') + '</div>'
      + '<button type="button" class="btn btn-dashed" id="toggle-custom">' + icon('plus', 18) + 'Create custom box</button>');
  }

  function customPreview() {
    const box = { lengthCm: Number(state.custom.lengthCm), breadthCm: Number(state.custom.breadthCm), heightCm: Number(state.custom.heightCm) };
    if (box.lengthCm > 0 && box.breadthCm > 0 && box.heightCm > 0) {
      return icon('box', 16) + '<span>Volumetric weight <strong>' + displayKg(volumetricKg(box)) + '</strong></span>';
    }
    return icon('info', 16) + '<span>Enter the outer size of the box in centimetres.</span>';
  }

  function dimensionField(id, label, value) {
    return '<label class="field">' + label + '<span class="affix"><input class="input" id="' + id + '" inputmode="decimal" placeholder="0" value="' + escapeHtml(value) + '" /><span class="suffix">cm</span></span></label>';
  }

  function boxCreateModal() {
    return modal('box-create', 'Create custom box', 'close-box-create',
      banner(state.pickerError)
      + '<div class="sheet-body stack"><label class="field">Name<input class="input" id="custom-name" value="' + escapeHtml(state.custom.name) + '" placeholder="e.g. Shoe box" /></label>'
      + '<div class="grid-3">' + dimensionField('custom-length', 'Length', state.custom.lengthCm) + dimensionField('custom-breadth', 'Breadth', state.custom.breadthCm) + dimensionField('custom-height', 'Height', state.custom.heightCm) + '</div>'
      + '<div class="preview" id="custom-preview">' + customPreview() + '</div></div>'
      + '<div class="sheet-actions">' + primaryButton('save-custom', state.busy ? 'Saving...' : 'Save and use') + '</div>');
  }

  function pickupOption(location) {
    const selected = String(location.id) === String(state.pickupLocationId);
    return '<button type="button" class="option' + (selected ? ' selected' : '') + '" data-choice="' + escapeHtml(String(location.id)) + '"' + disabled() + '>'
      + '<span class="radio"></span><span class="body"><span class="title">' + escapeHtml(locationTitle(location)) + '</span><span class="detail">' + escapeHtml(locationAddress(location)) + '</span><span class="tags">' + verifiedTag(location) + '</span></span></button>';
  }

  function pickupModal() {
    if (state.pickupCreateOpen) return pickupCreateModal();
    if (!state.pickupPickerOpen) return '';
    return modal('pickup-picker', 'Pickup location', 'close-pickup',
      '<div class="options" data-kind="pickup">' + state.locations.map(pickupOption).join('') + '</div>'
      + '<button type="button" class="btn btn-dashed" id="add-pickup">' + icon('plus', 18) + 'Add pickup location</button>');
  }

  function textField(name, label, draft, attrs) {
    return '<label class="field">' + label + '<input class="input" name="' + name + '" value="' + escapeHtml(draft[name] || '') + '"' + (attrs || '') + ' /></label>';
  }

  function pickupCreateModal() {
    const draft = state.pickupDraft || {};
    return modal('pickup-create', 'Add pickup location', 'close-pickup-create',
      banner(state.pickupError)
      + '<form id="create-location" class="stack">'
      + textField('name', 'Contact name', draft, ' autocomplete="name" placeholder="Who hands over the parcel"')
      + '<div class="grid-2">'
      + textField('phone', 'Phone', draft, ' type="tel" inputmode="numeric" autocomplete="tel" placeholder="10-digit mobile"')
      + textField('email', 'Email', draft, ' type="email" autocomplete="email" placeholder="you@store.com"')
      + '</div>'
      + textField('address', 'Address', draft, ' autocomplete="street-address" placeholder="Building, street, area"')
      + '<div class="grid-2">'
      + textField('city', 'City', draft, ' autocomplete="address-level2"')
      + textField('pin_code', 'PIN code', draft, ' inputmode="numeric" maxlength="6" autocomplete="postal-code"')
      + '</div>'
      + textField('state', 'State', draft, ' autocomplete="address-level1"')
      + primaryButton('save-location', state.busy ? 'Saving...' : 'Save location', 'submit')
      + '</form>');
  }

  function etaTime(etd) {
    const time = Date.parse(etd || '');
    return Number.isFinite(time) ? time : Infinity;
  }

  function courierSection() {
    if (!state.rates.length) {
      return '<section class="card empty-state"><span class="ico">' + icon('truck', 26) + '</span><h2>No couriers available</h2><p>No courier serves this route at this weight. Go back and try another pickup location or box.</p></section>';
    }
    const multiple = state.rates.length > 1;
    const cheapest = state.rates.reduce((best, rate) => Number(rate.rate) < Number(best.rate) ? rate : best, state.rates[0]);
    const fastest = state.rates.reduce((best, rate) => etaTime(rate.etd) < etaTime(best.etd) ? rate : best, state.rates[0]);
    const hasEta = etaTime(fastest.etd) !== Infinity;
    return '<div class="options">' + state.rates.map((rate) => {
      const tags = [];
      if (rate.is_recommended) tags.push('<span class="tag brand">Recommended</span>');
      if (multiple && rate === cheapest) tags.push('<span class="tag ok">Cheapest</span>');
      if (multiple && hasEta && rate === fastest) tags.push('<span class="tag warn">Fastest</span>');
      const meta = [];
      if (rate.etd) meta.push('<span>' + icon('clock', 14) + 'ETA ' + escapeHtml(rate.etd) + '</span>');
      if (Number(rate.rating) > 0) meta.push('<span><span class="star">' + icon('star', 14) + '</span>' + Number(rate.rating).toFixed(1) + '</span>');
      const selected = String(rate.courier_company_id) === String(state.courierId);
      return '<button type="button" class="option' + (selected ? ' selected' : '') + '" data-courier="' + escapeHtml(rate.courier_company_id) + '" data-rate="' + escapeHtml(rate.rate) + '"' + disabled() + '>'
        + '<span class="radio"></span><span class="body"><span class="title">' + escapeHtml(rate.courier_name) + '</span>'
        + (tags.length ? '<span class="tags">' + tags.join('') + '</span>' : '')
        + (meta.length ? '<span class="meta">' + meta.join('') + '</span>' : '')
        + '</span><span class="price">' + escapeHtml(money(rate.rate)) + '</span></button>';
    }).join('') + '</div>';
  }

  function courierIntro() {
    const location = selectedLocation();
    const count = state.rates.length;
    if (!count) return intro('Choose a courier', '');
    const route = location && location.pin_code && model.destinationPin
      ? ' from <strong>' + escapeHtml(location.pin_code) + '</strong> to <strong>' + escapeHtml(model.destinationPin) + '</strong>'
      : '';
    return intro('Choose a courier', count + (count === 1 ? ' courier can' : ' couriers can') + ' carry this ' + escapeHtml(displayKg(chargeableKg(selectedBox()))) + ' parcel' + route + '.');
  }

  function summaryRow(iconName, iconClass, label, title, detail) {
    return '<div class="summary-row"><span class="ico ' + iconClass + '">' + icon(iconName, 18) + '</span><span class="body"><span class="kicker">' + escapeHtml(label) + '</span><span class="title">' + escapeHtml(title) + '</span>'
      + (detail ? '<span class="detail">' + escapeHtml(detail) + '</span>' : '') + '</span></div>';
  }

  function reviewSection() {
    const box = selectedBox();
    const courier = selectedCourier();
    const location = selectedLocation();
    return '<section class="card summary">'
      + summaryRow('store', 'from', 'Pickup from', location ? locationTitle(location) : 'Not selected', location ? locationAddress(location) : '')
      + summaryRow('pin', 'to', 'Deliver to', model.destinationName || 'Customer', (model.destinationLines || []).join(', '))
      + summaryRow('box', '', 'Package', box.name + ' · ' + boxDimensions(box), 'Chargeable weight ' + displayKg(chargeableKg(box)))
      + (model.cod
        ? summaryRow('cash', '', 'Payment', 'Cash on delivery', 'Collect ' + money(model.codAmount))
        : summaryRow('card', '', 'Payment', 'Prepaid', 'Payment already collected'))
      + summaryRow('truck', '', 'Courier', courier ? courier.courier_name : 'Not selected', courier && courier.etd ? 'ETA ' + courier.etd : '')
      + '<div class="total"><span>Shipping charge</span><strong>' + escapeHtml(courier ? money(courier.rate) : '—') + '</strong></div>'
      + '</section>'
      + '<p class="note">' + icon('wallet', 16) + 'Paid from your Shiprocket wallet</p>';
  }

  function render() {
    let body = topbar() + steps() + banner(state.error);
    if (state.step === 1) {
      const findingCouriers = state.busy && !state.pickerOpen && !state.customOpen && !state.pickupPickerOpen && !state.pickupCreateOpen;
      body += intro('Parcel details', 'Check the pickup and delivery addresses, then pick a box.')
        + '<div class="stack">' + routeCard() + packageCard() + paymentCard() + '</div>'
        + footer(primaryButton('continue-parcel', findingCouriers ? 'Finding couriers...' : 'Find couriers'))
        + boxPicker() + pickupModal();
    } else if (state.step === 2) {
      const courier = selectedCourier();
      body += courierIntro() + courierSection()
        + footer('<div class="footer-sum"><span>Shipping</span><strong>' + escapeHtml(courier ? money(courier.rate) : '—') + '</strong></div>' + primaryButton('continue-courier', 'Continue'));
    } else {
      body += intro('Review and confirm', 'We’ll book the courier, generate the label and schedule the pickup.')
        + reviewSection()
        + footer(primaryButton('confirm-pickup', state.busy ? 'Scheduling...' : 'Confirm pickup'));
    }
    app.innerHTML = body;
    const open = app.querySelector('.sheet-backdrop');
    shownModal = open ? open.id : '';
    document.body.classList.toggle('locked', Boolean(open));
    if (state.step !== shownStep || (state.error && state.error !== shownError)) window.scrollTo({ top: 0, behavior: 'smooth' });
    shownStep = state.step;
    shownError = state.error;
    bind();
    syncSheetViewport();
  }

  function resetSheetViewport(backdrop, sheet) {
    backdrop.style.height = '';
    backdrop.style.top = '';
    backdrop.style.bottom = '';
    sheet.style.height = '';
  }

  function adjustSheetViewport() {
    const backdrop = document.getElementById('box-create');
    const sheet = backdrop && backdrop.querySelector('.sheet');
    if (!backdrop || !sheet) return;
    const vv = window.visualViewport;
    if (!vv || window.matchMedia('(min-width: 600px)').matches) {
      resetSheetViewport(backdrop, sheet);
      return;
    }
    const obscured = window.innerHeight - (vv.offsetTop + vv.height);
    if (obscured < 80) {
      resetSheetViewport(backdrop, sheet);
      return;
    }
    const available = Math.floor(vv.height) + 'px';
    backdrop.style.height = available;
    backdrop.style.top = Math.round(vv.offsetTop) + 'px';
    backdrop.style.bottom = 'auto';
    sheet.style.height = available;
  }

  function syncSheetViewport() {
    if (!viewportBound && window.visualViewport) {
      viewportBound = true;
      window.visualViewport.addEventListener('resize', adjustSheetViewport);
      window.visualViewport.addEventListener('scroll', adjustSheetViewport);
    }
    adjustSheetViewport();
  }

  function bind() {
    const weightInput = document.getElementById('actual-weight');
    if (weightInput) {
      weightInput.addEventListener('input', () => {
        state.actualInput = weightInput.value;
        const chargeable = document.getElementById('chargeable-weight');
        if (chargeable) chargeable.textContent = displayKg(chargeableKg(selectedBox()));
        const hint = document.getElementById('weight-hint');
        if (hint) hint.textContent = weightHint();
        const label = document.getElementById('actual-label');
        if (label) label.textContent = model.weightEstimated && !weightEdited() ? 'Actual (est.)' : 'Actual';
      });
    }
    const openPicker = document.getElementById('open-box-picker');
    if (openPicker) openPicker.addEventListener('click', () => {
      closeModals();
      state.pickerError = '';
      state.pickerOpen = true;
      render();
    });
    const openPickup = document.getElementById('open-pickup-picker');
    if (openPickup) openPickup.addEventListener('click', () => {
      closeModals();
      state.pickupError = '';
      state.pickupPickerOpen = true;
      render();
    });
    const openPickupCreate = document.getElementById('open-pickup-create');
    if (openPickupCreate) openPickupCreate.addEventListener('click', () => {
      closeModals();
      state.pickupError = '';
      state.pickupCreateOpen = true;
      render();
    });
    app.querySelectorAll('[data-choice]').forEach((button) => {
      button.addEventListener('click', () => {
        const kind = button.parentElement?.getAttribute('data-kind');
        if (kind === 'pickup') {
          state.pickupLocationId = button.getAttribute('data-choice');
          state.pickupPickerOpen = false;
          state.pickupCreateOpen = false;
          state.pickupError = '';
        } else {
          state.boxKey = button.getAttribute('data-choice');
          state.pickerOpen = false;
          state.customOpen = false;
          state.pickerError = '';
        }
        render();
      });
    });
    app.querySelectorAll('[data-courier]').forEach((button) => {
      button.addEventListener('click', () => {
        state.courierId = button.getAttribute('data-courier');
        render();
      });
    });
    bindModal('box-picker', () => {
      state.pickerOpen = false;
      state.pickerError = '';
      render();
    });
    bindModal('box-create', () => {
      state.customOpen = false;
      state.pickerError = '';
      state.pickerOpen = true;
      render();
    });
    bindModal('pickup-picker', () => {
      state.pickupPickerOpen = false;
      state.pickupError = '';
      render();
    });
    bindModal('pickup-create', () => {
      state.pickupCreateOpen = false;
      state.pickupError = '';
      if (state.locations.length) state.pickupPickerOpen = true;
      render();
    });
    const toggle = document.getElementById('toggle-custom');
    if (toggle) {
      toggle.addEventListener('click', () => {
        state.pickerOpen = false;
        state.customOpen = true;
        state.pickerError = '';
        render();
      });
    }
    const preview = document.getElementById('custom-preview');
    for (const [id, key] of [['custom-name', 'name'], ['custom-length', 'lengthCm'], ['custom-breadth', 'breadthCm'], ['custom-height', 'heightCm']]) {
      const input = document.getElementById(id);
      if (!input) continue;
      input.addEventListener('input', () => {
        state.custom[key] = input.value;
        if (preview) preview.innerHTML = customPreview();
      });
    }
    const saveCustom = document.getElementById('save-custom');
    if (saveCustom) saveCustom.addEventListener('click', () => { void saveCustomBox(); });
    const closePicker = document.getElementById('close-picker');
    if (closePicker) closePicker.addEventListener('click', () => {
      state.pickerOpen = false;
      state.pickerError = '';
      render();
    });
    const closeBoxCreate = document.getElementById('close-box-create');
    if (closeBoxCreate) closeBoxCreate.addEventListener('click', () => {
      state.customOpen = false;
      state.pickerError = '';
      state.pickerOpen = true;
      render();
    });
    const addPickup = document.getElementById('add-pickup');
    if (addPickup) addPickup.addEventListener('click', () => {
      state.pickupPickerOpen = false;
      state.pickupCreateOpen = true;
      state.pickupError = '';
      render();
    });
    const closePickup = document.getElementById('close-pickup');
    if (closePickup) closePickup.addEventListener('click', () => {
      state.pickupPickerOpen = false;
      render();
    });
    const closePickupCreate = document.getElementById('close-pickup-create');
    if (closePickupCreate) closePickupCreate.addEventListener('click', () => {
      state.pickupCreateOpen = false;
      state.pickupError = '';
      if (state.locations.length) state.pickupPickerOpen = true;
      render();
    });
    const create = document.getElementById('create-location');
    if (create) {
      create.addEventListener('submit', async (event) => {
        event.preventDefault();
        state.pickupError = '';
        const data = new FormData(create);
        const body = {};
        for (const [key, value] of data.entries()) body[key] = String(value);
        state.pickupDraft = body;
        state.busy = true;
        render();
        try {
          const created = await request('/shipping/in/shiprocket/shipments/locations', { method: 'POST', body });
          if (created?.id) state.pickupLocationId = String(created.id);
          state.pickupCreateOpen = false;
          state.pickupPickerOpen = false;
          state.pickupDraft = {};
          await loadLocations();
        } catch (error) {
          state.pickupError = error.message;
          state.pickupCreateOpen = true;
          state.busy = false;
          render();
        }
      });
    }
    const parcel = document.getElementById('continue-parcel');
    if (parcel) parcel.addEventListener('click', () => { void goToCouriers(); });
    const courier = document.getElementById('continue-courier');
    if (courier) courier.addEventListener('click', () => {
      if (!selectedCourier()) {
        state.error = 'Choose a courier.';
        render();
        return;
      }
      state.error = '';
      state.step = 3;
      render();
    });
    const confirm = document.getElementById('confirm-pickup');
    if (confirm) confirm.addEventListener('click', () => { void confirmPickup(); });
    const back = document.getElementById('back');
    if (back) back.addEventListener('click', () => {
      state.error = '';
      state.step = Math.max(1, state.step - 1);
      render();
    });
  }

  function closeModals() {
    state.pickerOpen = false;
    state.customOpen = false;
    state.pickupPickerOpen = false;
    state.pickupCreateOpen = false;
  }

  function bindModal(id, close) {
    const dialog = document.getElementById(id);
    if (!dialog) return;
    dialog.addEventListener('click', close);
    const card = dialog.querySelector('.sheet');
    if (card) card.addEventListener('click', (event) => event.stopPropagation());
  }

  function preferredPickupId(locations) {
    const verified = locations.find((location) => location.phone_verified === 1);
    const chosen = verified || locations[0];
    return chosen ? String(chosen.id) : '';
  }

  async function saveCustomBox() {
    const lengthCm = Number(state.custom.lengthCm);
    const breadthCm = Number(state.custom.breadthCm);
    const heightCm = Number(state.custom.heightCm);
    if (!(lengthCm > 0) || !(breadthCm > 0) || !(heightCm > 0)) {
      state.pickerError = 'Enter the length, breadth, and height for the custom box.';
      render();
      return;
    }
    state.busy = true;
    state.pickerError = '';
    render();
    try {
      const saved = await request('/shipping/in/shiprocket/shipments/boxes', {
        method: 'POST',
        body: {
          name: state.custom.name.trim(),
          lengthCm,
          breadthCm,
          heightCm,
        },
      });
      model.savedBoxes = [saved].concat(model.savedBoxes || []);
      state.boxKey = saved.id;
      state.pickerOpen = false;
      state.customOpen = false;
      state.custom = { name: '', lengthCm: '', breadthCm: '', heightCm: '' };
      state.pickerError = '';
    } catch (error) {
      state.pickerError = error.message;
    }
    state.busy = false;
    render();
  }

  async function goToCouriers() {
    state.error = '';
    const box = selectedBox();
    if (!box) {
      state.error = 'Choose a box.';
      render();
      return;
    }
    if (!state.pickupLocationId) {
      state.error = 'Add a pickup location before choosing a courier.';
      render();
      return;
    }
    const typed = parsedActualKg();
    if (typed == null || typed < 0) {
      state.error = 'Enter the actual weight in kilograms.';
      render();
      return;
    }
    const weight = Number(formatKg(chargeableKg(box)));
    if (!(weight >= 0.1)) {
      state.error = 'This parcel needs a weight of at least 0.1 kg.';
      render();
      return;
    }
    state.busy = true;
    render();
    try {
      const result = await request('/shipping/in/shiprocket/shipments/rates', {
        method: 'POST',
        body: { pickupLocationId: Number(state.pickupLocationId), weight: formatKg(weight) },
      });
      state.rates = result.items || [];
      const recommended = state.rates.find((rate) => rate.is_recommended) || state.rates[0];
      state.courierId = recommended ? String(recommended.courier_company_id) : '';
      state.step = 2;
      state.error = '';
    } catch (error) {
      state.error = error.message;
    }
    state.busy = false;
    render();
  }

  async function confirmPickup() {
    const box = selectedBox();
    const courier = selectedCourier();
    if (!box || !courier || !state.pickupLocationId) {
      state.error = 'Go back and complete the parcel and courier steps.';
      render();
      return;
    }
    state.busy = true;
    state.error = '';
    render();
    try {
      await request('/shipping/in/shiprocket/shipments/confirm', {
        method: 'POST',
        body: {
          pickupLocationId: Number(state.pickupLocationId),
          courierCompanyId: String(courier.courier_company_id),
          rate: Number(courier.rate || 0),
          boxName: box.name,
          weight: formatKg(chargeableKg(box)),
          length: box.lengthCm,
          breadth: box.breadthCm,
          height: box.heightCm,
        },
      });
      const next = new URL(location.href);
      next.searchParams.set('done', '1');
      history.replaceState({}, '', next);
      notifyDone();
      const pickup = selectedLocation();
      document.body.classList.remove('locked');
      window.scrollTo({ top: 0 });
      booking.innerHTML = '<section class="card success">' + successMark
        + '<h1>Pickup scheduled</h1><p>The label and manifest are ready on the order. You can close this page.</p>'
        + '<div class="summary">'
        + summaryRow('truck', '', 'Courier', courier.courier_name, [money(courier.rate), courier.etd ? 'ETA ' + courier.etd : ''].filter(Boolean).join(' · '))
        + (pickup ? summaryRow('store', 'from', 'Pickup from', locationTitle(pickup), locationAddress(pickup)) : '')
        + '</div></section>';
    } catch (error) {
      state.error = error.message;
      state.busy = false;
      render();
    }
  }

  async function loadLocations() {
    const result = await request('/shipping/in/shiprocket/shipments/locations');
    state.locations = result.locations || [];
    const stillThere = state.locations.some((location) => String(location.id) === String(state.pickupLocationId));
    if (!stillThere) state.pickupLocationId = preferredPickupId(state.locations);
    state.busy = false;
    render();
  }

  loadLocations().catch((error) => {
    app.innerHTML = topbar() + '<section class="card empty-state"><span class="ico">' + icon('alert', 26) + '</span><h2>Couldn’t load pickup locations</h2><p>' + escapeHtml(error.message) + '</p><button type="button" class="btn btn-secondary" id="retry">' + icon('refresh', 18) + 'Try again</button></section>';
    document.getElementById('retry').addEventListener('click', () => location.reload());
  });
</script>`)
}
