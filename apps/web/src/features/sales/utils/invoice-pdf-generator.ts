import { SaleDetailResponse, SaleResponse } from '../services/sales-api';
import { formatCurrency, formatDateTime, getActiveCurrency } from '@/lib/format';
import { resolveBrandPrimaryRgb } from '@/lib/brand-colors';
import { toast } from 'sonner';

export interface PharmacyBrandingOptions {
  storeName?: string;
  tenantName?: string;
  address?: string;
  phone?: string;
  email?: string;
  ntn?: string;
  dslNumber?: string;
  receiptFooter?: string;
  logoUrl?: string;
  currency?: string;
}

/**
 * Generates and downloads a formal, branded A4 Tax Invoice PDF (Standard Invoice format)
 * Suitable for insurance, tax filing, hospitals, corporate and retail customers.
 */
export async function downloadA4TaxInvoicePdf(
  sale: SaleDetailResponse | SaleResponse,
  branding?: PharmacyBrandingOptions,
) {
  try {
    // Capture currency synchronously before async jsPDF import so branch switches mid-load cannot mutate denomination
    const currency =
      branding?.currency || (sale as any).store?.currency || getActiveCurrency();
    const { jsPDF } = await import('jspdf');

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4', // 210 x 297 mm
    });

    const primaryColor = resolveBrandPrimaryRgb();
    const darkColor = [30, 41, 59];
    const mutedColor = [100, 116, 139];
    const lightBg = [248, 250, 252];
    const borderColor = [226, 232, 240];

    const storeTitle =
      branding?.storeName ||
      (sale as any).store?.name ||
      'Dispenco Pharmacy Dispensary';
    const storeAddress =
      (branding?.address || (sale as any).store?.address || '').trim() || null;
    const dslNo =
      branding?.dslNumber ||
      (sale as any).store?.dslNumber ||
      (sale as any).store?.licenseNumber ||
      null;
    const ntnNo = branding?.ntn || (sale as any).store?.ntn || null;
    const phoneNo = branding?.phone || (sale as any).store?.phone || null;
    const isVoided = sale.status === 'VOIDED';

    let currentY = 18;

    // Header Top Banner
    pdf.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    pdf.rect(14, currentY, 182, 1.5, 'F');
    currentY += 8;

    // Store Branding & Document Title
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(18);
    pdf.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    pdf.text(storeTitle, 14, currentY);

    pdf.setFontSize(16);
    pdf.setTextColor(darkColor[0], darkColor[1], darkColor[2]);
    pdf.text('TAX INVOICE', 196, currentY, { align: 'right' });
    currentY += 6;

    // Subtitle & Pharmacy Drug License details
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(mutedColor[0], mutedColor[1], mutedColor[2]);
    const headerSubline = [storeAddress, phoneNo ? `Phone: ${phoneNo}` : null]
      .filter(Boolean)
      .join(' • ');
    if (headerSubline) {
      pdf.text(headerSubline, 14, currentY);
    }

    pdf.setFont('helvetica', 'bold');
    pdf.text(`ORIGINAL FOR RECIPIENT`, 196, currentY, { align: 'right' });
    currentY += 4.5;

    const credParts = [
      dslNo ? `Licence No: ${dslNo}` : null,
      ntnNo ? (ntnNo.toUpperCase().startsWith('NTN') ? ntnNo : `NTN: ${ntnNo}`) : null,
    ].filter(Boolean);

    if (credParts.length > 0) {
      pdf.setFont('helvetica', 'normal');
      pdf.text(credParts.join(' | '), 14, currentY);
    }

    if (isVoided) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.setTextColor(220, 38, 38);
      pdf.text('VOIDED INVOICE', 196, currentY, { align: 'right' });
    }
    currentY += 8;

    // Divider
    pdf.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    pdf.setLineWidth(0.4);
    pdf.line(14, currentY, 196, currentY);
    currentY += 6;

    // 2-Column Info Cards: Customer / Billed To & Invoice Metadata
    const colWidth = 88;
    const infoBoxHeight = 33;

    // Left Box: Billed To (Customer)
    pdf.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
    pdf.roundedRect(14, currentY, colWidth, infoBoxHeight, 2, 2, 'F');
    pdf.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    pdf.roundedRect(14, currentY, colWidth, infoBoxHeight, 2, 2, 'D');

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(mutedColor[0], mutedColor[1], mutedColor[2]);
    pdf.text('BILLED TO (CUSTOMER)', 18, currentY + 5);

    const rawSale = sale as any;
    const custName =
      rawSale.customer?.name ||
      rawSale.customerName ||
      'Walk-in Retail Customer';
    const custPhone =
      rawSale.customer?.phone || rawSale.customerPhone || 'N/A';
    const custAddr = rawSale.customer?.address || 'Counter Walk-in';

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.setTextColor(darkColor[0], darkColor[1], darkColor[2]);
    pdf.text(custName.slice(0, 35), 18, currentY + 11);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(mutedColor[0], mutedColor[1], mutedColor[2]);
    pdf.text(`Phone: ${custPhone}`, 18, currentY + 17);
    pdf.text(`Address: ${custAddr.slice(0, 42)}`, 18, currentY + 22);

    // Right Box: Invoice Metadata
    const rightBoxX = 108;
    pdf.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
    pdf.roundedRect(rightBoxX, currentY, colWidth, infoBoxHeight, 2, 2, 'F');
    pdf.roundedRect(rightBoxX, currentY, colWidth, infoBoxHeight, 2, 2, 'D');

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(mutedColor[0], mutedColor[1], mutedColor[2]);
    pdf.text('INVOICE DETAILS', rightBoxX + 4, currentY + 5);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(darkColor[0], darkColor[1], darkColor[2]);

    pdf.text(`Invoice No:`, rightBoxX + 4, currentY + 11);
    pdf.setFont('helvetica', 'bold');
    pdf.text(`#${sale.receiptNumber}`, rightBoxX + colWidth - 4, currentY + 11, { align: 'right' });

    pdf.setFont('helvetica', 'normal');
    pdf.text(`Date & Time:`, rightBoxX + 4, currentY + 16.5);
    pdf.text(formatDateTime(sale.createdAt), rightBoxX + colWidth - 4, currentY + 16.5, { align: 'right' });

        const docName = rawSale.doctorName || 'Self';
    pdf.setFont('helvetica', 'normal');
    pdf.text(`Doctor / Ref:`, rightBoxX + 4, currentY + 22);
    pdf.setFont('helvetica', 'bold');
    pdf.text(docName.slice(0, 20), rightBoxX + colWidth - 4, currentY + 22, { align: 'right' });

    const paymentMode = rawSale.paymentMethod || rawSale.payment?.method || 'CASH';
    const totalRefunded =
      typeof rawSale.totalRefunded === 'number'
        ? rawSale.totalRefunded
        : Array.isArray(rawSale.returns)
        ? rawSale.returns.reduce((acc: number, r: any) => acc + Number(r.refundAmount || 0), 0)
        : 0;
    const isFullyReturned =
      sale.status === 'RETURNED' ||
      Boolean(rawSale.isFullyReturned) ||
      ((sale.items || []).length > 0 &&
        (sale.items || []).every((it: any) => (it.returnedQuantity || 0) >= it.quantity));
    const isPartiallyReturned =
      !isFullyReturned &&
      (sale.status === 'PARTIAL_RETURN' ||
        Boolean(rawSale.isPartiallyReturned) ||
        totalRefunded > 0);
    const statusLabel = isVoided
      ? 'VOIDED'
      : isFullyReturned
      ? 'RETURNED'
      : isPartiallyReturned
      ? 'PARTIAL RETURN'
      : 'PAID';
    pdf.setFont('helvetica', 'normal');
    pdf.text(`Payment Mode:`, rightBoxX + 4, currentY + 27.5);
    pdf.setFont('helvetica', 'bold');
    pdf.text(
      `${paymentMode} (${statusLabel})`,
      rightBoxX + colWidth - 4,
      currentY + 27.5,
      { align: 'right' },
    );

    currentY += infoBoxHeight + 8;

    // Table Header
    const tableHeaderY = currentY;
    const tableHeaderHeight = 8;
    pdf.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    pdf.roundedRect(14, tableHeaderY, 182, tableHeaderHeight, 1.5, 1.5, 'F');

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(255, 255, 255);

    pdf.text('#', 17, tableHeaderY + 5.5);
    pdf.text('Medicine / Product Description', 25, tableHeaderY + 5.5);
    pdf.text('Batch', 98, tableHeaderY + 5.5);
    pdf.text('Expiry', 120, tableHeaderY + 5.5);
    pdf.text('Qty', 140, tableHeaderY + 5.5, { align: 'center' });
    pdf.text('Price', 160, tableHeaderY + 5.5, { align: 'right' });
    pdf.text('Total', 192, tableHeaderY + 5.5, { align: 'right' });

    currentY += tableHeaderHeight + 2;

    // Line Items
    const items = sale.items || [];
    pdf.setFontSize(8);

    items.forEach((item, index) => {
      const isAltRow = index % 2 === 1;
      if (isAltRow) {
        pdf.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
        pdf.rect(14, currentY - 1, 182, 8, 'F');
      }

      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(mutedColor[0], mutedColor[1], mutedColor[2]);
      pdf.text(String(index + 1), 17, currentY + 4);

      // Medicine Name & Generic subtext
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(darkColor[0], darkColor[1], darkColor[2]);
      const prodName = item.productName || 'Medicine Item';
      pdf.text(prodName.slice(0, 36), 25, currentY + 4);

      // Batch & Expiry
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(mutedColor[0], mutedColor[1], mutedColor[2]);
      pdf.text(item.batchNumber ? String(item.batchNumber).slice(0, 10) : '-', 98, currentY + 4);

      const expStr = item.expiryDate ? item.expiryDate.slice(0, 7) : '-';
      pdf.text(expStr, 120, currentY + 4);

      // Qty, Unit Price, Line Total
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(darkColor[0], darkColor[1], darkColor[2]);
      pdf.text(String(item.quantity), 140, currentY + 4, { align: 'center' });

      pdf.setFont('helvetica', 'normal');
      pdf.text(Number(item.unitPrice).toFixed(2), 160, currentY + 4, { align: 'right' });

      pdf.setFont('helvetica', 'bold');
      pdf.text(Number(item.lineTotal).toFixed(2), 192, currentY + 4, { align: 'right' });

      currentY += 7.5;

      // Handle page overflow if order has many items
      if (currentY > 245) {
        pdf.addPage();
        currentY = 20;
      }
    });

    currentY += 2;
    pdf.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    pdf.setLineWidth(0.4);
    pdf.line(14, currentY, 196, currentY);
    currentY += 6;

    const discount = Number(sale.discountAmount || 0);
    const tax = Number(sale.taxAmount || 0);
    const grandTotal = Number(sale.totalAmount);

    // Ensure the full totals & terms block (including optional discount, tax, and refund rows) fits above the footer at 287mm
    const termsBlockHeight = 44.5;
    const rightTotalsBlockHeight =
      19.5 + (discount > 0 ? 5.5 : 0) + (tax > 0 ? 5.5 : 0) + (totalRefunded > 0 ? 19.5 : 0);
    const requiredTotalsHeight = Math.max(termsBlockHeight, rightTotalsBlockHeight);
    const footerSafeLimitY = 280;
    if (currentY + requiredTotalsHeight > footerSafeLimitY) {
      pdf.addPage();
      currentY = 20;
    }

    // Totals & Regulatory Terms Section
    const totalsStartY = currentY;

    // Left Side: Terms, Return Policy & Official Stamp
    const termsWidth = 105;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(darkColor[0], darkColor[1], darkColor[2]);
    pdf.text('Terms & Pharmacy Regulations:', 14, totalsStartY + 3);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(mutedColor[0], mutedColor[1], mutedColor[2]);

    const termsLines = [
      '1. Medicines requiring refrigeration (2°C-8°C) are non-returnable once dispensed.',
      '2. Other goods may be returned/exchanged within 7 days with original intact packaging.',
      '3. Computer generated tax invoice. Valid without physical signature.',
      '4. Regulated under Drug Act 1976 and provincial healthcare authorities.',
    ];

    let termY = totalsStartY + 7.5;
    termsLines.forEach((t) => {
      pdf.text(t, 14, termY);
      termY += 4;
    });

    // Pharmacist Signature & Stamp Box
    pdf.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    pdf.rect(14, termY + 3, 50, 18, 'D');
    pdf.setFontSize(6.5);
    pdf.setTextColor(mutedColor[0], mutedColor[1], mutedColor[2]);
    pdf.text('Authorised Dispenser / Stamp', 16, termY + 19);

    // Right Side: Financial Breakdown Box
    const totalsBoxX = 125;
    const totalsBoxWidth = 71;

    let subtotalCalc = 0;
    items.forEach((i) => {
      subtotalCalc += i.unitPrice * i.quantity;
    });

    const subtotal = subtotalCalc;

    let calcY = totalsStartY + 3;

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(mutedColor[0], mutedColor[1], mutedColor[2]);

    pdf.text('Gross Subtotal:', totalsBoxX, calcY);
    pdf.text(`${currency} ${subtotal.toFixed(2)}`, 196, calcY, { align: 'right' });
    calcY += 5.5;

    if (discount > 0) {
      pdf.setTextColor(16, 185, 129); // green
      pdf.text('Total Discount:', totalsBoxX, calcY);
      pdf.text(`-${currency} ${discount.toFixed(2)}`, 196, calcY, { align: 'right' });
      calcY += 5.5;
    }

    if (tax > 0) {
      pdf.setTextColor(mutedColor[0], mutedColor[1], mutedColor[2]);
      pdf.text('Sales Tax / GST:', totalsBoxX, calcY);
      pdf.text(`+${currency} ${tax.toFixed(2)}`, 196, calcY, { align: 'right' });
      calcY += 5.5;
    }

    // Grand Total Highlight Banner
    calcY += 1;
    pdf.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    pdf.roundedRect(totalsBoxX - 2, calcY, totalsBoxWidth + 2, 10, 1.5, 1.5, 'F');

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.setTextColor(255, 255, 255);
    pdf.text('NET PAYABLE:', totalsBoxX + 2, calcY + 6.5);
    pdf.text(`${currency} ${grandTotal.toFixed(2)}`, 194, calcY + 6.5, { align: 'right' });

    if (totalRefunded > 0) {
      calcY += 14;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8.5);
      pdf.setTextColor(220, 38, 38);
      pdf.text('Less Refund Issued:', totalsBoxX, calcY);
      pdf.text(`-${currency} ${totalRefunded.toFixed(2)}`, 196, calcY, { align: 'right' });
      calcY += 5.5;
      const netRetained = Math.max(0, Number((grandTotal - totalRefunded).toFixed(2)));
      pdf.setTextColor(darkColor[0], darkColor[1], darkColor[2]);
      pdf.text('Net Retained Total:', totalsBoxX, calcY);
      pdf.text(`${currency} ${netRetained.toFixed(2)}`, 196, calcY, { align: 'right' });
    }

    // Page Footer at bottom of A4
    pdf.setFont('helvetica', 'italic');
    pdf.setFontSize(7.5);
    pdf.setTextColor(mutedColor[0], mutedColor[1], mutedColor[2]);
    pdf.text(
      `${storeTitle} • Powered by Dispenco Pharmacy Management Suite`,
      105,
      287,
      { align: 'center' },
    );

    const filename = `Tax-Invoice-${sale.receiptNumber}.pdf`;
    pdf.save(filename);
    toast.success(`Branded Tax Invoice downloaded: ${filename}`);
  } catch (err) {
    console.error('Failed to generate A4 tax invoice:', err);
    toast.error('Failed to generate A4 Tax Invoice PDF.');
  }
}

/**
 * Enhanced 80mm High-Speed Thermal Receipt PDF Generator
 */
export async function generateThermalReceiptPdf(
  sale: SaleResponse | SaleDetailResponse,
  storeName?: string,
  currencyOverride?: string,
) {
  const rawSale = sale as any;
  const currency = currencyOverride || rawSale.store?.currency || getActiveCurrency();
  const { jsPDF } = await import('jspdf');

  const items = sale.items || [];
  const displayName = storeName || (sale as any).store?.name || 'Pharmacy Store';
  const storeAddress = (sale as any).store?.address || '';
  const isVoided = sale.status === 'VOIDED';
  const custName = rawSale.customer?.name || rawSale.customerName;
  const discount = Number(sale.discountAmount || 0);
  const taxAmount = Number((sale as any).taxAmount || 0);
  const totalRefunded =
    typeof rawSale.totalRefunded === 'number'
      ? rawSale.totalRefunded
      : Array.isArray(rawSale.returns)
      ? rawSale.returns.reduce((acc: number, r: any) => acc + Number(r.refundAmount || 0), 0)
      : 0;
  const footerText =
    (sale as any).store?.receiptFooter ||
    'Thank you for choosing us! Please retain receipt for returns within 7 days.';

  // Pre-measure wrapped lines so the 80mm thermal PDF height fits all content without clipping
  const measurePdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [80, 200] });

  measurePdf.setFont('helvetica', 'bold');
  measurePdf.setFontSize(13);
  const storeNameLines = measurePdf.splitTextToSize(displayName, 68) as string[];

  measurePdf.setFont('helvetica', 'normal');
  measurePdf.setFontSize(7.5);
  const addrLines = storeAddress ? (measurePdf.splitTextToSize(storeAddress, 68) as string[]) : [];

  const measuredItems = items.map((item) => {
    measurePdf.setFont('helvetica', 'bold');
    measurePdf.setFontSize(8);
    const nameLines = measurePdf.splitTextToSize(item.productName || 'Medicine', 70) as string[];

    let batchLines: string[] = [];
    if (item.batchNumber) {
      measurePdf.setFont('helvetica', 'normal');
      measurePdf.setFontSize(6.5);
      const exp = item.expiryDate ? ` | Exp: ${item.expiryDate.slice(0, 7)}` : '';
      batchLines = measurePdf.splitTextToSize(`Batch: ${item.batchNumber}${exp}`, 70) as string[];
    }
    return { item, nameLines, batchLines };
  });

  measurePdf.setFont('helvetica', 'italic');
  measurePdf.setFontSize(7);
  const footerLines = measurePdf.splitTextToSize(footerText, 68) as string[];

  let measuredHeight = 11 + storeNameLines.length * 5;
  if (addrLines.length > 0) measuredHeight += addrLines.length * 3.4 + 1;
  measuredHeight += 4.5; // Receipt #
  if (isVoided) measuredHeight += 4.5;
  measuredHeight += 4.5; // Divider
  measuredHeight += 4 + 4 + (custName ? 4 : 0) + 4; // Metadata lines
  measuredHeight += 4.5 + 2 + 4.5; // Divider + Table header
  for (const entry of measuredItems) {
    measuredHeight += entry.nameLines.length * 3.6 + 3.8 + entry.batchLines.length * 3.2 + 0.8;
  }
  measuredHeight += 1 + 4.5; // Divider
  measuredHeight += 4 + (discount > 0 ? 4 : 0) + (taxAmount > 0 ? 4 : 0); // Subtotal/Discount/Tax
  measuredHeight += 5.5; // Grand Total
  if (totalRefunded > 0) measuredHeight += 4 + 5; // Refund + Net Retained
  measuredHeight += 5 + 4.5; // Payment + Divider
  measuredHeight += footerLines.length * 3.2 + 12; // Footer + bottom padding

  const pdfHeight = Math.max(120, Math.ceil(measuredHeight));

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [80, pdfHeight],
  });

  // Store Header
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(13);
  pdf.setTextColor(0, 0, 0);
  pdf.text(storeNameLines, 40, 11, { align: 'center' });

  let currentY = 11 + storeNameLines.length * 5;

  if (addrLines.length > 0) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(80, 80, 80);
    pdf.text(addrLines, 40, currentY, { align: 'center' });
    currentY += addrLines.length * 3.4 + 1;
    pdf.setTextColor(0, 0, 0);
  }

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.text(`Receipt #: ${sale.receiptNumber}`, 40, currentY, { align: 'center' });
  currentY += 4.5;

  if (isVoided) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.setTextColor(220, 38, 38);
    pdf.text('*** VOIDED TRANSACTION ***', 40, currentY, { align: 'center' });
    pdf.setTextColor(0, 0, 0);
    currentY += 4.5;
  }

  // Dashed Divider Line
  pdf.setDrawColor(180, 180, 180);
  pdf.setLineDashPattern([1.5, 1.5], 0);
  pdf.line(6, currentY, 74, currentY);
  currentY += 4.5;

  // Metadata
  pdf.setFontSize(8);
  pdf.text(`Date & Time: ${formatDateTime(sale.createdAt)}`, 6, currentY);
  currentY += 4;
  const cashierDisplay =
    (rawSale.user?.name && rawSale.user.name !== 'Pharmacy Staff' ? rawSale.user.name : null) ||
    (rawSale.cashierName && rawSale.cashierName !== 'Pharmacy Staff' ? rawSale.cashierName : null) ||
    rawSale.user?.name ||
    rawSale.cashierName ||
    'Staff';
  pdf.text(`Cashier: ${cashierDisplay}`, 6, currentY);
  currentY += 4;

  if (custName) {
    pdf.text(`Customer: ${custName}`, 6, currentY);
    currentY += 4;
  }
  const doctorName = rawSale.doctorName || 'Self';
  pdf.text(`Doctor: ${doctorName}`, 6, currentY);
  currentY += 4;

  // Dashed Divider Line
  pdf.line(6, currentY, 74, currentY);
  currentY += 4.5;

  // Table Header
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.text('ITEM', 5, currentY);
  pdf.text('TOTAL', 75, currentY, { align: 'right' });
  currentY += 2;
  pdf.line(5, currentY, 75, currentY);
  currentY += 4.5;

  // Line Items (2-line thermal layout prevents name/qty/total overlap)
  measuredItems.forEach(({ item, nameLines, batchLines }) => {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.text(nameLines, 5, currentY);
    currentY += nameLines.length * 3.6;

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    const unitLabel = item.unit ? ` ${item.unit}` : '';
    const qtyStr = `${item.quantity}${unitLabel} × ${Number(item.unitPrice).toFixed(0)}`;
    pdf.text(qtyStr, 5, currentY);
    pdf.text(`${Number(item.lineTotal).toFixed(2)} ${currency}`, 75, currentY, { align: 'right' });
    currentY += 3.8;

    if (batchLines.length > 0) {
      pdf.setFontSize(6.5);
      pdf.setTextColor(100, 100, 100);
      pdf.text(batchLines, 5, currentY);
      pdf.setFontSize(8);
      pdf.setTextColor(0, 0, 0);
      currentY += batchLines.length * 3.2;
    }
    currentY += 0.8;
  });

  currentY += 1;
  pdf.line(6, currentY, 74, currentY);
  currentY += 4.5;

  // Financials
  const subtotal = Number((sale as any).subtotal || sale.totalAmount);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.text('Subtotal:', 6, currentY);
  pdf.text(`${subtotal.toFixed(2)} ${currency}`, 74, currentY, { align: 'right' });
  currentY += 4;

  if (discount > 0) {
    pdf.text('Discount:', 6, currentY);
    pdf.text(`-${discount.toFixed(2)} ${currency}`, 74, currentY, { align: 'right' });
    currentY += 4;
  }

  if (taxAmount > 0) {
    pdf.text('Tax (GST):', 6, currentY);
    pdf.text(`+${taxAmount.toFixed(2)} ${currency}`, 74, currentY, { align: 'right' });
    currentY += 4;
  }

  // GRAND TOTAL
  const isFullyReturned =
    sale.status === 'RETURNED' ||
    Boolean(rawSale.isFullyReturned) ||
    (items.length > 0 && items.every((it: any) => (it.returnedQuantity || 0) >= it.quantity));
  const isPartiallyReturned =
    !isFullyReturned &&
    (sale.status === 'PARTIAL_RETURN' ||
      Boolean(rawSale.isPartiallyReturned) ||
      totalRefunded > 0);
  const thermalStatusLabel = isVoided
    ? 'VOIDED'
    : isFullyReturned
    ? 'RETURNED'
    : isPartiallyReturned
    ? 'PARTIAL RETURN'
    : 'PAID';

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10.5);
  pdf.text('GRAND TOTAL:', 6, currentY);
  pdf.text(`${Number(sale.totalAmount).toFixed(2)} ${currency}`, 74, currentY, { align: 'right' });
  currentY += 5.5;

  if (totalRefunded > 0) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.text('Refund Issued:', 6, currentY);
    pdf.text(`-${totalRefunded.toFixed(2)} ${currency}`, 74, currentY, { align: 'right' });
    currentY += 4;

    const netRetained = Math.max(0, Number((Number(sale.totalAmount) - totalRefunded).toFixed(2)));
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9.5);
    pdf.text('NET RETAINED:', 6, currentY);
    pdf.text(`${netRetained.toFixed(2)} ${currency}`, 74, currentY, { align: 'right' });
    currentY += 5;
  }

  // Payment Details
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  const paymentStr = rawSale.paymentMethod || rawSale.payment?.method || 'CASH';
  pdf.text(`Payment Method: ${paymentStr} (${thermalStatusLabel})`, 6, currentY);
  currentY += 5;

  // Footer
  pdf.line(6, currentY, 74, currentY);
  currentY += 4.5;

  pdf.setFont('helvetica', 'italic');
  pdf.setFontSize(7);
  pdf.text(footerLines, 40, currentY, { align: 'center' });

  return pdf;
}

export async function downloadThermalReceiptPdf(
  sale: SaleResponse | SaleDetailResponse,
  storeName?: string,
  currencyOverride?: string,
) {
  const capturedCurrency = currencyOverride || (sale as any).store?.currency || getActiveCurrency();
  try {
    const pdf = await generateThermalReceiptPdf(sale, storeName, capturedCurrency);
    pdf.save(`Receipt-${sale.receiptNumber}.pdf`);
    toast.success('Thermal Receipt PDF downloaded successfully!');
  } catch (err) {
    console.error('Thermal PDF download error:', err);
    toast.error('Failed to generate thermal receipt PDF.');
  }
}

/**
 * Shares the 80mm Thermal Receipt PDF directly via WhatsApp with the PDF file attached on mobile (Web Share API),
 * or auto-downloads the PDF file and opens WhatsApp Web with the receipt text and link on desktop.
 */
export async function shareThermalReceiptOnWhatsApp(
  sale: SaleResponse | SaleDetailResponse,
  storeName?: string,
) {
  try {
    const rawPhone = sale.customer?.phone || '';
    const cleanPhone = rawPhone.replace(/\D/g, '');
    const receiptUrl =
      typeof window !== 'undefined' ? `${window.location.origin}/pos/receipt/${sale.id}` : '';

    const itemsList = (sale.items || [])
      .map(
        (it) =>
          `• ${it.productName} (${it.quantity} ${it.unit || ''}) - ${formatCurrency(it.lineTotal)}`,
      )
      .slice(0, 5)
      .join('\n');
    const extraItems =
      (sale.items?.length || 0) > 5
        ? `\n...and ${(sale.items?.length || 0) - 5} more item(s)`
        : '';

    const textMessage = `🧾 *Pharmacy Receipt: ${sale.receiptNumber}*
🏪 *${storeName || (sale as any).store?.name || 'Pharmacy Store'}*
👤 *Customer:* ${(sale as any).customerName || (sale as any).customer?.name || 'Valued Customer'}
💳 *Payment:* ${(sale as any).paymentMethod || (sale as any).payment?.method || 'CASH'}
💰 *Total Paid:* ${formatCurrency(sale.totalAmount)}

📦 *Purchased Items:*
${itemsList}${extraItems}

📄 *View Receipt Online:*
${receiptUrl}

Thank you for your visit!`;

    // 1. Generate the PDF instance
    const pdf = await generateThermalReceiptPdf(sale, storeName);
    const pdfBlob = pdf.output('blob');
    const pdfFileName = `Receipt-${sale.receiptNumber}.pdf`;
    const pdfFile = new File([pdfBlob], pdfFileName, {
      type: 'application/pdf',
    });

    // 2. Check if device supports Web Share API with files (iOS Safari, Android Chrome)
    if (
      typeof navigator !== 'undefined' &&
      navigator.canShare &&
      navigator.canShare({ files: [pdfFile] })
    ) {
      await navigator.share({
        files: [pdfFile],
        title: `Receipt #${sale.receiptNumber}`,
        text: textMessage,
      });
      toast.success('Sharing receipt PDF via WhatsApp...');
      return;
    }

    // 3. Fallback for Desktop/Unsupported browsers:
    // Download the PDF automatically so the user has the file immediately
    pdf.save(pdfFileName);

    // Open WhatsApp with prefilled message
    const encodedText = encodeURIComponent(textMessage);
    const waUrl = cleanPhone
      ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodedText}`
      : `https://api.whatsapp.com/send?text=${encodedText}`;

    window.open(waUrl, '_blank', 'noopener,noreferrer');
    toast.success('Receipt PDF downloaded & WhatsApp opened!');
  } catch (err: any) {
    if (err?.name === 'AbortError') return; // User cancelled share sheet
    console.error('WhatsApp share error:', err);
    toast.error('Could not share PDF directly. Opening WhatsApp...');
  }
}
