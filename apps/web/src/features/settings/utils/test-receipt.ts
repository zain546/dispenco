import type { SaleDetailResponse } from '@/features/sales/services/sales-api';

export interface SampleReceiptInput {
  storeId?: string;
  storeName: string;
  storeAddress?: string;
  currency?: string;
  receiptFooter?: string;
  cashierId?: string;
  cashierName?: string;
}

/**
 * Builds a deterministic sample sale payload matching SaleDetailResponse / SaleItemData
 * for testing 58mm/80mm thermal printers from Settings.
 */
export function buildSampleTestSale(input: SampleReceiptInput): SaleDetailResponse {
  const nowIso = new Date().toISOString();
  return {
    id: 'test-receipt',
    receiptNumber: 'REC-TEST-0001',
    status: 'COMPLETED',
    createdAt: nowIso,
    discountAmount: 20,
    taxAmount: 0,
    totalAmount: 400,
    doctorName: 'Self',
    store: {
      id: input.storeId ?? 'sample',
      name: input.storeName || 'Dispenco Pharmacy',
      address: input.storeAddress || null,
      currency: input.currency,
      receiptFooter:
        input.receiptFooter ||
        'Thank you for choosing us! Retain receipt for returns/exchanges within 7 days.',
    },
    payment: { method: 'CASH', amount: 400, status: 'COMPLETED' },
    items: [
      {
        id: 'i1',
        productId: 'sample-prod-1',
        productName: 'Panadol 500mg',
        unit: 'Pack',
        batchNumber: 'B-2026-01',
        expiryDate: '2027-08-31T00:00:00.000Z',
        quantity: 2,
        unitPrice: 120,
        discount: 0,
        taxApplied: 0,
        lineTotal: 240,
      },
      {
        id: 'i2',
        productId: 'sample-prod-2',
        productName: 'Augmentin 625mg',
        unit: 'Pack',
        batchNumber: 'B-2026-09',
        expiryDate: '2027-11-30T00:00:00.000Z',
        quantity: 1,
        unitPrice: 180,
        discount: 20,
        taxApplied: 0,
        lineTotal: 160,
      },
    ],
  };
}
