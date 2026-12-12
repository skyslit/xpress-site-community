import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { OrderDocumentData } from './data';
import { textRuns, Weight } from './text';
import { COLORS, formatDate, formatTime, num, PageSize } from './common';

/** Invoice PDF: the only rendering of the invoice (no HTML version exists). */
export function buildInvoice(data: OrderDocumentData, page: PageSize): TDocumentDefinitions {
    const { order, site, storeName, currencySymbol, storeAddress: sellerAddr, mainBranch, logo } = data;

    const margin = Math.round(Math.min(40, page.width * 0.067));
    const contentWidth = page.width - margin * 2;
    const scale = Math.min(1, contentWidth / 515);
    const fs = (size: number) => Math.round(size * scale * 10) / 10;

    const money = (value: unknown) => `${currencySymbol} ${num(value).toFixed(2)}`;
    const t = (value: unknown, weight: Weight = 'normal') => ({ text: textRuns(value, weight) });

    const paymentLabels: Record<string, string> = {
        pending: 'Pending', partially_paid: 'Partially Paid', paid: 'Paid', failed: 'Failed', refunded: 'Refunded',
    };
    const paymentLabel = paymentLabels[order?.paymentStatus] || paymentLabels.pending;
    const pricing = order?.pricing || {};
    const hasDiscount = num(pricing.discount) > 0;
    const showBeforeDiscount =
        pricing.subtotalBeforeDiscount != null && Number.isFinite(Number(pricing.subtotalBeforeDiscount));
    const orderTax = num(pricing.tax ?? pricing.totalTax ?? 0);
    const paymentExtraLine = num(pricing.paymentFee ?? pricing.paymentExtraCharge ?? pricing.codExtraCharge ?? 0);
    const handlingFee = num(pricing.handlingFee ?? 0);
    const amountDueNow = num(pricing.amountDueNow ?? 0);
    const payOnDelivery = num(pricing.payOnDeliveryAmount ?? 0);
    const paymentStatus = order?.paymentStatus || 'pending';
    const showPaymentSplit =
        (paymentStatus === 'pending' || paymentStatus === 'partially_paid') && (amountDueNow > 0 || payOnDelivery > 0);
    const coupons: any[] = Array.isArray(order?.coupons)
        ? order.coupons.filter((c: any) => c && typeof c === 'object' && String(c.code ?? '').trim())
        : [];
    const couponDetail = (coupon: any) => {
        const amount = Number(coupon?.discountAmount);
        if (!Number.isFinite(amount)) return '';
        if (coupon.discountType === 'percentage') return `${amount}% off`;
        if (coupon.discountType === 'fixed') return `${currencySymbol}${amount.toFixed(2)} off`;
        return '';
    };
    const addr = order?.deliveryAddress || {};
    const payMethod = order?.paymentMethod || {};
    const sellerAddressLine = [sellerAddr.fullAddress, sellerAddr.district, sellerAddr.state, sellerAddr.pincode]
        .filter(Boolean).join(', ').replace(/\s+,/g, ',').trim();
    const sellerGstin = String(site?.meta?.gstin || '').trim();
    const sellerState = sellerAddr.state || '';
    const customerAddressLine = [addr.address, [addr.city, addr.state, addr.pinCode].filter(Boolean).join(', ')]
        .filter(Boolean).join(', ').replace(/\s+,/g, ',').trim();
    const supportEmail = String(mainBranch?.meta?.contact?.email || '').trim();
    const gst = order?.gstBreakdown || {};
    const isInternational = order?.deliveryMeta?.deliveryOptionId === 'international';
    const storeCountryCode = String(site?.meta?.countryCode || '').trim().toUpperCase();
    const isIndia = !storeCountryCode || storeCountryCode === 'IN';
    const taxLabel = isIndia ? 'GST' : 'Tax';
    const taxIdLabel = isIndia ? 'GSTIN' : 'Tax ID';
    const gstEnabled = Boolean(sellerGstin);
    const showHsn = isIndia && gstEnabled;
    const items: any[] = Array.isArray(order?.items) ? order.items : [];
    const itemGst = items.reduce((acc, item) => {
        const tb = item.taxBreakdown || {};
        acc.cgst += num(tb.cgst); acc.sgst += num(tb.sgst); acc.igst += num(tb.igst);
        return acc;
    }, { cgst: 0, sgst: 0, igst: 0 });
    const gstCgst = num(gst.cgst ?? itemGst.cgst);
    const gstSgst = num(gst.sgst ?? itemGst.sgst);
    const gstIgst = num(gst.igst ?? itemGst.igst);
    const hasCgstSgst = gstCgst > 0 || gstSgst > 0;
    const showCgstSgst = showHsn && !isInternational && hasCgstSgst;
    const showIgst = showHsn && !isInternational && !hasCgstSgst && gstIgst > 0;
    const itemsTotal = items.reduce((sum, item) => sum + num(item.finalPriceAfterTax ?? item.price ?? 0), 0);

    // ---------------------------------------------------------------- header
    const header = {
        columns: [
            {
                width: '*',
                columns: [
                    ...(logo ? [{ image: logo, fit: [fs(130), fs(36)] as [number, number], width: 'auto' as const, margin: [0, 0, fs(8), 0] as [number, number, number, number] }] : []),
                    { ...t(storeName, 'bold'), fontSize: fs(18), color: COLORS.gray900, width: '*' as const, margin: [0, logo ? fs(6) : 0, 0, 0] as [number, number, number, number] },
                ],
            },
            {
                width: 'auto',
                stack: [
                    { text: sellerGstin ? 'TAX INVOICE' : 'INVOICE', bold: true, fontSize: fs(18), color: COLORS.gray900, alignment: 'right' },
                    { ...t(`#${order.orderNumber ?? ''}`), fontSize: fs(9.5), color: COLORS.gray600, alignment: 'right', margin: [0, 2, 0, 0] },
                ],
            },
        ],
    } as Content;

    const rule = (width: number, color: string, top = 8, bottom = 8): Content => ({
        canvas: [{ type: 'line', x1: 0, y1: 0, x2: contentWidth, y2: 0, lineWidth: width, lineColor: color }],
        margin: [0, top, 0, bottom],
    });

    const sectionTitle = (title: string): Content => ({
        text: title.toUpperCase(), fontSize: fs(7.5), color: COLORS.gray500, characterSpacing: 0.8, margin: [0, 0, 0, 4],
        font: 'NotoSansSemiBold',
    });
    const labelled = (label: string, value: unknown): Content => ({
        text: [{ text: `${label}: `, bold: true }, ...textRuns(value)],
        fontSize: fs(9.5), color: COLORS.gray600, margin: [0, 1, 0, 0],
    });

    // ----------------------------------------------------- seller / bill to
    const seller: Content[] = [sectionTitle('Seller'), { ...t(storeName), fontSize: fs(9.5), color: COLORS.gray900 }];
    if (sellerAddressLine) seller.push(labelled('Address', sellerAddressLine));
    if (sellerGstin) seller.push(labelled(taxIdLabel, sellerGstin));
    if (sellerState) seller.push(labelled('State', sellerState));

    const billTo: Content[] = [sectionTitle('Bill To'), { ...t(addr.name, 'semibold'), fontSize: fs(10.5), color: COLORS.gray900 }];
    if (customerAddressLine) billTo.push({ ...t(customerAddressLine), fontSize: fs(9.5), color: COLORS.gray600, margin: [0, 2, 0, 0] });
    if (addr.phone) billTo.push({ ...t(`Phone: ${addr.phone}`), fontSize: fs(9.5), color: COLORS.gray600, margin: [0, 2, 0, 0] });
    if (addr.secondaryPhone) billTo.push({ ...t(`Alternate Phone: ${addr.secondaryPhone}`), fontSize: fs(9.5), color: COLORS.gray600 });
    if (order.customerInfo?.email) billTo.push({ ...t(`Email: ${order.customerInfo.email}`), fontSize: fs(9.5), color: COLORS.gray600 });

    const parties: Content = { columns: [{ stack: seller, width: '*' }, { stack: billTo, width: '*' }], columnGap: fs(24) };

    // ------------------------------------------------------------ meta line
    const invoiceTime = formatTime(order.orderDate);
    const metaLine: Content = {
        text: [
            { text: 'Invoice Date: ', bold: true, color: COLORS.gray700 },
            `${formatDate(order.orderDate)}${invoiceTime ? ` at ${invoiceTime}` : ''}      `,
            { text: 'Payment Method: ', bold: true, color: COLORS.gray700 },
            ...textRuns(payMethod.name || '—'),
            '      ',
            { text: 'Payment Status: ', bold: true, color: COLORS.gray700 },
            paymentLabel,
        ],
        fontSize: fs(9.5), color: COLORS.gray600, margin: [0, 0, 0, 0],
    };

    // ---------------------------------------------------------- items table
    const fixed: number[] = [];
    if (showHsn) fixed.push(0.11);
    fixed.push(0.08, 0.14);
    if (showCgstSgst) fixed.push(0.09, 0.09);
    if (showIgst) fixed.push(0.09);
    fixed.push(0.16);
    // pdfmake adds cell padding to each width; subtract it so the table fits.
    const padding = fs(6) * 2;
    const columnCount = fixed.length + 1;
    const usable = contentWidth - padding * columnCount - (columnCount + 1);
    const fixedWidths = fixed.map((f) => Math.floor(usable * f));
    const widths = ['*', ...fixedWidths];

    const th = (text: string, alignment: 'left' | 'right' = 'right'): TableCell => ({
        text, bold: true, color: COLORS.gray700, alignment, fillColor: COLORS.gray50, noWrap: alignment === 'right',
    });
    const td = (text: string, extra: Record<string, unknown> = {}): TableCell => ({
        text, alignment: 'right', color: COLORS.gray700, noWrap: true, ...extra,
    });

    const headRow: TableCell[] = [th('Item', 'left')];
    if (showHsn) headRow.push(th('HSN', 'left'));
    headRow.push(th('Qty'), th('Unit Price'));
    if (showCgstSgst) headRow.push(th('CGST'), th('SGST'));
    if (showIgst) headRow.push(th('IGST'));
    headRow.push(th('Total'));

    const bodyRows: TableCell[][] = items.map((item) => {
        const tb = item.taxBreakdown || {};
        const unitPrice = item.unitPrice != null ? num(item.unitPrice) : num(item.price ?? 0) / (num(item.quantity) || 1);
        const nameStack: Content[] = [{ ...t(item.name, 'semibold'), color: COLORS.gray900 }];
        if (item.isDigital) nameStack.push({ text: 'Digital', color: COLORS.gray500, margin: [0, 1, 0, 0] });
        if (item.extras?.optionTitle) nameStack.push({ ...t(`Variant: ${item.extras.optionTitle}`), color: COLORS.gray500, margin: [0, 1, 0, 0] });
        const row: TableCell[] = [{ stack: nameStack }];
        if (showHsn) row.push(td(String(item.hsnSacCode || ''), { alignment: 'left' }));
        row.push(td(String(item.quantity ?? '')), td(money(unitPrice)));
        if (showCgstSgst) row.push(td(money(tb.cgst)), td(money(tb.sgst)));
        if (showIgst) row.push(td(money(tb.igst)));
        row.push(td(money(item.finalPriceAfterTax ?? item.price ?? 0), { bold: true, color: COLORS.gray900 }));
        return row;
    });

    const footRow: TableCell[] = [{ text: 'Total', bold: true, color: COLORS.gray700, fillColor: COLORS.gray50 }];
    const blank = (): TableCell => ({ text: '', fillColor: COLORS.gray50 });
    if (showHsn) footRow.push(blank());
    footRow.push(blank(), blank());
    if (showCgstSgst) footRow.push(td(money(gstCgst), { fillColor: COLORS.gray50 }), td(money(gstSgst), { fillColor: COLORS.gray50 }));
    if (showIgst) footRow.push(td(money(gstIgst), { fillColor: COLORS.gray50 }));
    footRow.push(td(money(itemsTotal), { bold: true, color: COLORS.gray900, fillColor: COLORS.gray50 }));

    const lastBodyLine = bodyRows.length + 1;
    const itemsTable: Content = {
        table: { headerRows: 1, widths, body: [headRow, ...bodyRows, footRow] },
        fontSize: fs(8.5),
        layout: {
            hLineWidth: (i, node) => (i === 0 || i === node.table.body.length ? 1 : i === lastBodyLine ? 1.5 : 0.75),
            vLineWidth: (i, node) => (i === 0 || i === node.table.widths!.length ? 1 : 0),
            hLineColor: (i) => (i === 1 || (i > 1 && i < lastBodyLine) ? COLORS.gray100 : COLORS.gray200),
            vLineColor: () => COLORS.gray200,
            paddingLeft: () => fs(6), paddingRight: () => fs(6),
            paddingTop: () => fs(6), paddingBottom: () => fs(6),
        },
        margin: [0, 6, 0, 0],
    };

    // --------------------------------------------------------------- totals
    const totalsRows: TableCell[][] = [];
    const totalsRow = (label: Content, value: string, valueColor: string = COLORS.gray900) => totalsRows.push([
        { ...(label as object), color: COLORS.gray600 } as TableCell,
        { text: value, alignment: 'right', bold: true, color: valueColor, noWrap: true },
    ]);
    totalsRow({ text: 'Subtotal' }, money(pricing.subtotal ?? 0));
    totalsRow({ text: 'Shipping' }, money(pricing.shipping ?? pricing.deliveryFee ?? 0));
    if (handlingFee > 0) totalsRow({ text: 'Handling Fee' }, money(handlingFee));
    totalsRow(
        { text: ['Tax', ...(showHsn && !isInternational ? [{ text: ' (GST)', fontSize: fs(7.5), color: COLORS.gray400 }] : [])] },
        money(isInternational && gstEnabled ? (gst.totalTax ?? orderTax) : orderTax),
    );
    if (paymentExtraLine > 0) totalsRow({ text: 'Payment Method Fee' }, money(paymentExtraLine));
    if (showBeforeDiscount) totalsRow({ text: 'Subtotal (before discount)' }, money(pricing.subtotalBeforeDiscount));
    if (hasDiscount) totalsRow({ text: 'Discount' }, `−${money(pricing.discount)}`, COLORS.emerald700);
    totalsRows.push([
        {
            text: ['Grand Total', ...(gstEnabled ? [{ text: ` (incl. ${taxLabel})`, fontSize: fs(7.5), bold: false, color: COLORS.gray500 }] : [])],
            bold: true, color: COLORS.gray900, fillColor: COLORS.gray50,
        },
        { text: money(pricing.totalWithTax ?? 0), alignment: 'right', bold: true, color: COLORS.gray900, fillColor: COLORS.gray50, noWrap: true },
    ]);

    const totalsBox: Content[] = [];
    if (coupons.length > 0) {
        totalsBox.push({
            stack: [
                sectionTitle(`Coupon${coupons.length > 1 ? 's' : ''} applied`),
                ...coupons.map((coupon) => {
                    const detail = couponDetail(coupon);
                    return {
                        text: [
                            ...textRuns(String(coupon.code ?? '').trim(), 'semibold'),
                            ...(detail ? [{ text: ` (${detail})`, color: COLORS.gray500 }] : []),
                        ],
                        color: COLORS.gray900, margin: [0, 1, 0, 0] as [number, number, number, number],
                    };
                }),
            ],
            margin: [fs(8), fs(6), fs(8), fs(6)],
        });
    }
    const totalsTable: Content = {
        table: { widths: ['*', 'auto'], body: totalsRows },
        layout: {
            hLineWidth: (i, node) => (i === 0 || i === node.table.body.length ? 0 : i === node.table.body.length - 1 ? 1.5 : 0.75),
            vLineWidth: () => 0,
            hLineColor: () => COLORS.gray200,
            paddingLeft: () => fs(8), paddingRight: () => fs(8),
            paddingTop: () => fs(4), paddingBottom: () => fs(4),
        },
    };
    totalsBox.push(totalsTable);
    if (showPaymentSplit) {
        const lines: Content[] = [];
        if (amountDueNow > 0) {
            lines.push({ columns: [{ text: 'Paid now (online)', bold: true, color: COLORS.emerald700 }, { text: money(amountDueNow), bold: true, color: COLORS.emerald700, alignment: 'right', width: 'auto' }] });
        }
        if (payOnDelivery > 0) {
            lines.push({ columns: [{ text: 'Due on delivery', bold: true, color: COLORS.gray900 }, { text: money(payOnDelivery), bold: true, color: COLORS.gray900, alignment: 'right', width: 'auto' }], margin: [0, 3, 0, 0] });
        }
        const split: Content[] = [
            { ...(sectionTitle('Payment breakdown') as object), color: COLORS.gray700 } as Content,
            { table: { widths: ['*'], body: [[{ stack: lines }]] }, layout: boxLayout(fs(6)) },
        ];
        if (payMethod.prepaymentMethod?.name) {
            split.push({ text: [{ text: 'Prepayment method: ' }, ...textRuns(payMethod.prepaymentMethod.name)], fontSize: fs(7.5), color: COLORS.gray500, margin: [0, 3, 0, 0] });
        }
        totalsBox.push({ stack: split, margin: [fs(8), fs(6), fs(8), fs(6)] });
    }

    const totalsWidth = Math.min(contentWidth, 230);
    const totals: Content = {
        columns: [
            { text: '', width: '*' },
            {
                width: totalsWidth,
                table: { widths: ['*'], body: [[{ stack: totalsBox, margin: [-fs(6), -fs(6), -fs(6), -fs(6)] }]] },
                layout: boxLayout(fs(6)),
            },
        ],
        fontSize: fs(9.5),
        margin: [0, 12, 0, 0],
    };

    // --------------------------------------------------------------- footer
    const footer: Content[] = [
        rule(0.75, COLORS.gray200, 14, 8),
        { text: 'Thank you for your order. This is a computer generated invoice.', alignment: 'center', fontSize: fs(9.5), color: COLORS.gray500 },
    ];
    if (supportEmail) {
        footer.push({
            text: [{ text: 'For support contact: ' }, { text: supportEmail, color: COLORS.gray700, decoration: 'underline', link: `mailto:${supportEmail}` }],
            alignment: 'center', fontSize: fs(9.5), color: COLORS.gray500, margin: [0, 2, 0, 0],
        });
    }

    return {
        pageSize: { width: page.width, height: page.height },
        pageMargins: [margin, margin, margin, margin],
        info: { title: `Invoice ${order.orderNumber ?? ''}`.trim(), author: storeName },
        defaultStyle: { font: 'NotoSans', fontSize: fs(9.5), color: COLORS.gray900, lineHeight: 1.15 },
        content: [
            header,
            rule(1.5, COLORS.gray200, 10, 8),
            parties,
            rule(0.75, COLORS.gray200, 10, 6),
            metaLine,
            itemsTable,
            totals,
            ...footer,
        ],
    };
}

function boxLayout(pad: number) {
    return {
        hLineWidth: () => 1,
        vLineWidth: () => 1,
        hLineColor: () => COLORS.gray200,
        vLineColor: () => COLORS.gray200,
        paddingLeft: () => pad, paddingRight: () => pad,
        paddingTop: () => pad, paddingBottom: () => pad,
    };
}
