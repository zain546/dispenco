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
 * Builds a deterministic sample sale payload for testing 58mm/80mm thermal printers from Settings.
 */
export function buildSampleTestSale(input: SampleReceiptInput): SaleDetailResponse {
  const nowIso = new Date().toISOString();
  return {
    id: 'test-receipt',
    receiptNumber: 'REC-TEST-0001',
    status: 'COMPLETED',
    createdAt: nowIso,
    subtotal: 420,
    discountAmount: 20,
    taxAmount: 0,
    totalAmount: 400,
    doctorName: 'Self',
    store: {
      id: input.storeId ?? 'sample',
      name: input.storeName || 'Dispenco Pharmacy',
      address: input.storeAddress || 'Main Boulevard, Lahore',
      currency: input.currency,
      receiptFooter:
        input.receiptFooter ||
        'Thank you for choosing us! Retain receipt for returns/exchanges within 7 days.',
    },
    user: {
      id: input.cashierId ?? 'sample-user',
      name: input.cashierName || 'Counter Pharmacist',
    },
    payments: [{ id: 'p1', method: 'CASH', amount: 400, status: 'COMPLETED' }],
    items: [
      {
        id: 'i1',
        quantity: 2,
        unitPrice: 120,
        discount: 0,
        taxApplied: 0,
        unitType: 'PACK',
        product: { name: 'Panadol 500mg', unit: 'Pack' },
        batch: { batchNumber: 'B-2026-01', expiryDate: '2027-08-31T00:00:00.000Z' },
      },
      {
        id: 'i2',
        quantity: 1,
        unitPrice: 180,
        discount: 20,
        taxApplied: 0,
        unitType: 'PACK',
        product: { name: 'Augmentin 625mg', unit: 'Pack' },
        batch: { batchNumber: 'B-2026-09', expiryDate: '2027-11-30T00:00:00.000Z' },
      },
    ],
  } as unknown as SaleDetailResponse;
}
