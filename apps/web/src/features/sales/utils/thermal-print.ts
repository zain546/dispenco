import { SaleDetailResponse, SaleResponse } from '../services/sales-api';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { getPosPreferences } from '@/lib/pos-preferences';

export type ThermalPaperWidth = '80mm' | '58mm';

export interface PrintThermalReceiptOptions {
  storeName?: string;
  paperWidth?: ThermalPaperWidth;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildBarcodeSvg(value: string): string {
  const pattern: number[] = [2, 1, 1, 3, 1, 2];
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    pattern.push((code % 3) + 1, ((code >> 1) % 2) + 1, ((code >> 2) % 3) + 1, 1);
  }
  pattern.push(3, 1, 2, 1, 1, 2);

  const totalUnits = pattern.reduce((a, b) => a + b, 0);
  const scale = 152 / totalUnits;
  let x = 4;
  const rects: string[] = [];

  for (let idx = 0; idx < pattern.length; idx++) {
    const w = pattern[idx];
    const barWidth = Math.max(0.9, w * scale * 0.95);
    if (idx % 2 === 0) {
      rects.push(
        `<rect x="${x.toFixed(2)}" y="0" width="${barWidth.toFixed(2)}" height="32" fill="#000" />`,
      );
    }
    x += w * scale;
  }

  return `<svg width="160" height="32" viewBox="0 0 160 32" preserveAspectRatio="none" style="display:block;margin:4px auto 0;">${rects.join('')}</svg>`;
}

export function buildThermalReceiptHtml(
  sale: SaleResponse | SaleDetailResponse,
  options: PrintThermalReceiptOptions = {},
): string {
  const rawSale = sale as SaleDetailResponse & SaleResponse;
  const paperWidth = options.paperWidth ?? getPosPreferences().paperWidth;
  const printableWidth = paperWidth === '58mm' ? '52mm' : '72mm';
  const baseFontSize = paperWidth === '58mm' ? '10px' : '11px';

  const storeName = options.storeName || rawSale.store?.name || 'Pharmacy Store';
  const storeAddress = rawSale.store?.address || '';
  const storePhone = (rawSale.store as { phone?: string } | undefined)?.phone || '';
  const receiptFooter =
    (rawSale.store as { receiptFooter?: string } | undefined)?.receiptFooter ||
    'Thank you for choosing us! Retain receipt for returns/exchanges within 7 days.';

  const cashierDisplay =
    (rawSale.user?.name && rawSale.user.name !== 'Pharmacy Staff' ? rawSale.user.name : null) ||
    (rawSale.cashierName && rawSale.cashierName !== 'Pharmacy Staff' ? rawSale.cashierName : null) ||
    rawSale.user?.name ||
    rawSale.cashierName ||
    'Staff';

  const customerName = rawSale.customer?.name || rawSale.customerName || '';
  const customerPhone = rawSale.customer?.phone || '';
  const doctorName = rawSale.doctorName || 'Self';
  const items = rawSale.items || [];

  const subtotal =
    rawSale.subtotal != null
      ? Number(rawSale.subtotal)
      : items.reduce(
          (acc, item) => acc + Number(item.unitPrice || 0) * Number(item.quantity || 0),
          0,
        );
  const discountAmount = Number(rawSale.discountAmount || 0);
  const taxAmount = Number(rawSale.taxAmount || 0);
  const totalAmount = Number(rawSale.totalAmount || 0);

  const isVoided = rawSale.status === 'VOIDED';
  const returns = Array.isArray(rawSale.returns) ? rawSale.returns : [];
  const totalRefunded =
    typeof rawSale.totalRefunded === 'number'
      ? rawSale.totalRefunded
      : returns.reduce((acc, r) => acc + Number(r.refundAmount || 0), 0);
  const isFullyReturned =
    rawSale.status === 'RETURNED' ||
    Boolean(rawSale.isFullyReturned) ||
    (items.length > 0 && items.every((it) => (it.returnedQuantity || 0) >= it.quantity));
  const isPartiallyReturned =
    !isFullyReturned &&
    (rawSale.status === 'PARTIAL_RETURN' ||
      Boolean(rawSale.isPartiallyReturned) ||
      totalRefunded > 0);
  const netRetained = Math.max(0, Number((totalAmount - totalRefunded).toFixed(2)));
  const paymentMethod = rawSale.paymentMethod || rawSale.payment?.method || 'CASH';
  const statusLabel = isVoided
    ? 'VOIDED'
    : isFullyReturned
    ? 'RETURNED'
    : isPartiallyReturned
    ? 'PARTIAL RETURN'
    : 'PAID';

  const itemsHtml = items
    .map((item) => {
      const unitLabel = item.unit ? ` ${escapeHtml(item.unit)}` : '';
      const batchLine = item.batchNumber
        ? `<div class="item-meta">Batch: ${escapeHtml(item.batchNumber)}${
            item.expiryDate ? ` | Exp: ${escapeHtml(item.expiryDate.slice(0, 7))}` : ''
          }</div>`
        : '';
      const discountLine =
        Number(item.discount || 0) > 0
          ? `<div class="item-meta right">Discount: -${escapeHtml(formatCurrency(item.discount))}</div>`
          : '';
      const returnedLine =
        Number(item.returnedQuantity || 0) > 0
          ? `<div class="item-meta">Returned: ${escapeHtml(item.returnedQuantity)}${unitLabel}</div>`
          : '';

      return `
        <div class="item">
          <div class="item-row">
            <span class="item-name">${escapeHtml(item.productName || 'Medicine')}</span>
            <span class="item-total">${escapeHtml(formatCurrency(item.lineTotal))}</span>
          </div>
          <div class="item-meta">
            ${escapeHtml(item.quantity)}${unitLabel} &times; ${escapeHtml(formatCurrency(item.unitPrice))}
          </div>
          ${batchLine}
          ${discountLine}
          ${returnedLine}
        </div>
      `;
    })
    .join('');

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Receipt #${escapeHtml(rawSale.receiptNumber)}</title>
    <style>
      @page {
        /* Use printer driver's configured roll size (e.g., 80mm Receipt / 80mm x 3276mm) */
        size: auto;
        margin: 0mm;
      }
      * {
        box-sizing: border-box;
      }
      html, body {
        margin: 0;
        padding: 0;
        background: #ffffff;
        color: #000000;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
        font-size: ${baseFontSize};
        line-height: 1.35;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .receipt {
        width: ${printableWidth};
        max-width: ${printableWidth};
        margin: 0 auto;
        padding: 3mm 2mm;
      }
      .center { text-align: center; }
      .right { text-align: right; }
      .mono { font-family: 'Courier New', Courier, monospace; }
      .store-name {
        font-size: 15px;
        font-weight: 800;
        line-height: 1.2;
        margin: 0;
      }
      .muted {
        font-size: 9.5px;
        color: #222222;
        margin: 2px 0 0;
      }
      .void-banner {
        display: inline-block;
        margin-top: 4px;
        padding: 2px 6px;
        border: 1.5px solid #000;
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.06em;
      }
      .divider {
        border-top: 1px dashed #000000;
        margin: 6px 0;
      }
      .solid-divider {
        border-top: 1.5px solid #000000;
        margin: 6px 0;
      }
      .kv {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        font-size: 10px;
        margin: 2px 0;
      }
      .kv strong { font-weight: 700; }
      .table-head {
        display: flex;
        justify-content: space-between;
        font-size: 9.5px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        padding-bottom: 3px;
        border-bottom: 1px solid #000000;
        margin-bottom: 4px;
      }
      .item {
        padding: 3px 0;
        border-bottom: 1px dotted #888888;
      }
      .item:last-child {
        border-bottom: none;
      }
      .item-row {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 6px;
        font-weight: 700;
      }
      .item-name {
        flex: 1;
        word-break: break-word;
      }
      .item-total {
        flex-shrink: 0;
        font-family: 'Courier New', Courier, monospace;
        font-weight: 700;
      }
      .item-meta {
        font-size: 9.5px;
        color: #222222;
        margin-top: 1px;
      }
      .grand-total {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        font-size: 13px;
        font-weight: 900;
        padding: 4px 0 2px;
      }
      .payment-box {
        border: 1px solid #000000;
        padding: 4px 6px;
        margin-top: 5px;
        font-size: 10px;
      }
      .footer {
        margin-top: 7px;
        text-align: center;
        font-size: 9.5px;
      }
      .barcode-text {
        font-family: 'Courier New', Courier, monospace;
        font-size: 9px;
        letter-spacing: 0.12em;
        margin-top: 2px;
      }
    </style>
  </head>
  <body>
    <div class="receipt">
      <div class="center">
        <p class="store-name">${escapeHtml(storeName)}</p>
        ${storeAddress ? `<p class="muted">${escapeHtml(storeAddress)}</p>` : ''}
        ${storePhone ? `<p class="muted">Tel: ${escapeHtml(storePhone)}</p>` : ''}
        <p class="muted mono">Receipt #: <strong>${escapeHtml(rawSale.receiptNumber)}</strong></p>
        ${isVoided ? `<div class="void-banner">VOIDED TRANSACTION</div>` : ''}
      </div>

      <div class="divider"></div>

      <div class="kv"><span>Date:</span><span><strong>${escapeHtml(formatDateTime(rawSale.createdAt))}</strong></span></div>
      <div class="kv"><span>Cashier:</span><span><strong>${escapeHtml(cashierDisplay)}</strong></span></div>
      <div class="kv"><span>Doctor / Ref:</span><span><strong>${escapeHtml(doctorName)}</strong></span></div>
      ${
        customerName
          ? `<div class="kv"><span>Customer:</span><span><strong>${escapeHtml(customerName)}${
              customerPhone ? ` (${escapeHtml(customerPhone)})` : ''
            }</strong></span></div>`
          : ''
      }

      <div class="divider"></div>

      <div class="table-head">
        <span>Item</span>
        <span>Total</span>
      </div>
      <div>${itemsHtml}</div>

      <div class="divider"></div>

      <div class="kv"><span>Subtotal:</span><span class="mono">${escapeHtml(formatCurrency(subtotal))}</span></div>
      ${
        discountAmount > 0
          ? `<div class="kv"><span>Discount:</span><span class="mono">-${escapeHtml(formatCurrency(discountAmount))}</span></div>`
          : ''
      }
      ${
        taxAmount > 0
          ? `<div class="kv"><span>Tax (GST):</span><span class="mono">+${escapeHtml(formatCurrency(taxAmount))}</span></div>`
          : ''
      }

      <div class="solid-divider"></div>
      <div class="grand-total">
        <span>GRAND TOTAL</span>
        <span class="mono">${escapeHtml(formatCurrency(totalAmount))}</span>
      </div>
      ${
        totalRefunded > 0
          ? `
            <div class="kv"><span>Refund Issued:</span><span class="mono">-${escapeHtml(formatCurrency(totalRefunded))}</span></div>
            <div class="grand-total" style="font-size:12px;">
              <span>NET RETAINED</span>
              <span class="mono">${escapeHtml(formatCurrency(netRetained))}</span>
            </div>
          `
          : ''
      }

      <div class="payment-box">
        <div class="kv" style="margin:0;">
          <span>Payment: <strong>${escapeHtml(paymentMethod)}</strong></span>
          <span>Status: <strong>${escapeHtml(statusLabel)}</strong></span>
        </div>
      </div>

      <div class="footer">
        <div>${escapeHtml(receiptFooter)}</div>
        ${buildBarcodeSvg(rawSale.receiptNumber)}
        <div class="barcode-text">${escapeHtml(rawSale.receiptNumber)}</div>
      </div>
    </div>
  </body>
</html>`;
}

/**
 * Prints an 80mm/58mm thermal receipt via an isolated hidden iframe so
 * dashboard layout CSS, dark mode, and popup blockers never interfere.
 */
export function printThermalReceipt(
  sale: SaleResponse | SaleDetailResponse,
  options: PrintThermalReceiptOptions = {},
): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }

  const html = buildThermalReceiptHtml(sale, options);
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';

  document.body.appendChild(iframe);

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 1000);
  };

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    cleanup();
    return false;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      cleanup();
    }
  };

  // Allow layout & SVG barcode paint before invoking browser print dialog
  setTimeout(triggerPrint, 120);
  return true;
}
