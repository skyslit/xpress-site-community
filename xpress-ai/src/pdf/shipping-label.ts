import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { OrderDocumentData } from './data';
import { textRuns, Weight } from './text';
import { COLORS, formatDate, num, PageSize } from './common';

/** The label's design width: 148mm (A5 width); smaller pages scale it down. */
const LABEL_WIDTH = 419.5;

/** Shipping label PDF: the only rendering of the label (no HTML version exists). */
export function buildShippingLabel(data: OrderDocumentData, page: PageSize): TDocumentDefinitions {
    const { order, storeName, currencySymbol, storeAddress: sellerAddr, mainBranch, labelItems } = data;

    const outerMargin = Math.round(Math.min(24, page.width * 0.04));
    const width = Math.min(LABEL_WIDTH, page.width - outerMargin * 2);
    const sideMargin = (page.width - width) / 2;
    const scale = width / LABEL_WIDTH;
    const fs = (size: number) => Math.round(size * scale * 10) / 10;
    const pad = (size: number) => Math.round(size * scale * 10) / 10;

    const t = (value: unknown, weight: Weight = 'normal') => ({ text: textRuns(value, weight) });
    const money = (value: unknown) => `${currencySymbol} ${num(value).toFixed(2)}`;

    const addr = order?.deliveryAddress || {};
    const sellerPhone = String(mainBranch?.meta?.contact?.phone || '').trim();
    const itemCount = labelItems.length || order?.items?.length || order?.orderItems?.length || 0;
    const sellerCityLine = [sellerAddr.fullAddress, sellerAddr.district].filter(Boolean)[0] || '';
    const sellerStateLine = [sellerAddr.state, sellerAddr.pincode].filter(Boolean).join(' – ');
    const customerStateLine = [addr.state, addr.pinCode].filter(Boolean).join(' – ');
    const pricing = order?.pricing || {};
    const paymentStatus = order?.paymentStatus || 'pending';
    const amountDueNow = num(pricing.amountDueNow ?? 0);
    const payOnDelivery = num(pricing.payOnDeliveryAmount ?? 0);
    const showCodCollect = (paymentStatus === 'pending' || paymentStatus === 'partially_paid') && payOnDelivery > 0;
    const isPartialCod = amountDueNow > 0;

    const sectionTitle = (title: string, bottom = 5): Content => ({
        text: title, font: 'NotoSansSemiBold', fontSize: fs(7), color: COLORS.gray500, characterSpacing: 1.2,
        margin: [0, 0, 0, pad(bottom)],
    });

    // Header strip
    const headerRow: TableCell = {
        columns: [
            { ...t(String(storeName).toUpperCase(), 'bold'), fontSize: fs(10), color: '#ffffff', characterSpacing: 0.4 },
            { text: 'SHIPPING LABEL', bold: true, fontSize: fs(10), color: '#ffffff', characterSpacing: 1.5, alignment: 'right', width: 'auto' },
        ],
        fillColor: COLORS.gray900,
        margin: [pad(4), pad(3), pad(4), pad(3)],
    };

    // FROM + order info
    const from: Content[] = [sectionTitle('FROM'), { ...t(storeName, 'semibold'), fontSize: fs(10.5) }];
    if (sellerCityLine) from.push({ ...t(sellerCityLine), color: COLORS.gray700, margin: [0, 1, 0, 0] });
    if (sellerStateLine) from.push({ ...t(sellerStateLine), color: COLORS.gray700 });
    if (sellerPhone) from.push({ ...t(`Ph: ${sellerPhone}`), color: COLORS.gray700, margin: [0, 3, 0, 0] });

    const orderInfo: Content[] = [
        sectionTitle('ORDER INFO'),
        { text: [{ text: 'Order: ', color: COLORS.gray500 }, ...textRuns(order.orderNumber, 'semibold')] },
        { text: [{ text: 'Date: ', color: COLORS.gray500 }, formatDate(order.orderDate)], margin: [0, 2, 0, 0] },
    ];
    if (itemCount > 0) orderInfo.push({ text: [{ text: 'Items: ', color: COLORS.gray500 }, String(itemCount)], margin: [0, 2, 0, 0] });

    const fromRow: TableCell = {
        table: { widths: ['*', pad(108)], body: [[{ stack: from }, { stack: orderInfo }]] },
        layout: {
            hLineWidth: () => 0,
            vLineWidth: (i) => (i === 1 ? 1.5 : 0),
            vLineColor: () => COLORS.gray900,
            paddingLeft: () => pad(10), paddingRight: () => pad(10),
            paddingTop: () => pad(10), paddingBottom: () => pad(10),
        },
        fontSize: fs(9),
        margin: [-pad(5), -pad(3), -pad(5), -pad(3)],
    };

    // DELIVER TO
    const deliver: Content[] = [
        sectionTitle('DELIVER TO', 9),
        { ...t(String(addr.name ?? '').toUpperCase(), 'black'), fontSize: fs(18), lineHeight: 1.05, color: COLORS.gray900 },
    ];
    if (addr.address) deliver.push({ ...t(addr.address, 'semibold'), fontSize: fs(12), color: COLORS.gray800, margin: [0, pad(6), 0, 0] });
    if (addr.city) deliver.push({ ...t(addr.city, 'semibold'), fontSize: fs(12), color: COLORS.gray800 });
    if (customerStateLine) deliver.push({ ...t(customerStateLine, 'semibold'), fontSize: fs(12), color: COLORS.gray900 });
    if (addr.country) deliver.push({ ...t(addr.country), fontSize: fs(10.5), color: COLORS.gray700 });
    if (addr.phone) deliver.push({ ...t(`Ph: ${addr.phone}`, 'semibold'), fontSize: fs(10.5), margin: [0, pad(9), 0, 0] });
    if (addr.secondaryPhone) deliver.push({ ...t(`Alt: ${addr.secondaryPhone}`, 'semibold'), fontSize: fs(10.5), margin: [0, pad(3), 0, 0] });
    const deliverRow: TableCell = { stack: deliver, margin: [pad(6), pad(6), pad(6), pad(6)] };

    const rows: TableCell[][] = [[headerRow], [fromRow], [deliverRow]];

    // Cash on delivery
    if (showCodCollect) {
        rows.push([{
            stack: [
                sectionTitle('PAYMENT', 6),
                {
                    columns: [
                        {
                            stack: [
                                { text: 'CASH ON DELIVERY', font: 'NotoSansBlack', fontSize: fs(12), characterSpacing: 0.4 },
                                ...(isPartialCod ? [{ text: `Already paid: ${money(amountDueNow)}`, fontSize: fs(9), color: COLORS.gray600, margin: [0, 2, 0, 0] as [number, number, number, number] }] : []),
                            ],
                        },
                        {
                            width: 'auto',
                            stack: [
                                ...(isPartialCod ? [{ text: 'REMAINING BALANCE', font: 'NotoSansSemiBold', fontSize: fs(7), color: COLORS.gray500, characterSpacing: 1.2, alignment: 'right' as const }] : []),
                                { text: money(payOnDelivery), font: 'NotoSansBlack', fontSize: fs(15), alignment: 'right' as const },
                            ],
                        },
                    ],
                },
            ],
            fillColor: COLORS.gray50,
            margin: [pad(6), pad(4), pad(6), pad(4)],
        }]);
    }

    // Items
    if (labelItems.length > 0) {
        rows.push([{
            stack: [
                sectionTitle('ITEMS', 6),
                ...labelItems.map((item, i): Content => ({
                    columns: [
                        {
                            stack: [
                                { ...t(item.name, 'semibold'), color: COLORS.gray900 },
                                ...(item.productCode ? [{ ...t(`Code: ${item.productCode}`), color: COLORS.gray500, margin: [0, 1, 0, 0] as [number, number, number, number] }] : []),
                            ],
                        },
                        { text: `Qty: ${item.quantity}`, font: 'NotoSansSemiBold', width: 'auto' as const, alignment: 'right' as const },
                    ],
                    columnGap: pad(10),
                    margin: [0, i === 0 ? 0 : pad(5), 0, 0] as [number, number, number, number],
                })),
            ],
            fontSize: fs(9),
            margin: [pad(6), pad(4), pad(6), pad(4)],
        } as TableCell]);
    }

    // Footer
    rows.push([{
        ...t(`System generated shipping label for ${order.orderNumber ?? ''}`),
        fontSize: fs(7), color: COLORS.gray400, alignment: 'center',
        margin: [pad(6), pad(2), pad(6), pad(2)],
    }]);

    return {
        pageSize: { width: page.width, height: page.height },
        pageMargins: [sideMargin, outerMargin, sideMargin, outerMargin],
        info: { title: `Shipping label ${order.orderNumber ?? ''}`.trim(), author: storeName },
        defaultStyle: { font: 'NotoSans', fontSize: fs(9), color: COLORS.gray900, lineHeight: 1.15 },
        content: [{
            table: { widths: ['*'], body: rows, dontBreakRows: true },
            layout: {
                // Bold black frame and a divider under every section.
                hLineWidth: () => 1.5,
                vLineWidth: () => 1.5,
                hLineColor: () => COLORS.gray900,
                vLineColor: () => COLORS.gray900,
                paddingLeft: () => pad(5), paddingRight: () => pad(5),
                paddingTop: () => pad(3), paddingBottom: () => pad(3),
            },
        }],
    };
}
