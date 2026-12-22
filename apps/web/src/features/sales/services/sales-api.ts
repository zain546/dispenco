import { apiClient } from '@/lib/api';

export interface CartItemInput {
  productId: string;
  quantity: number;
  unitPrice?: number;
  unitType?: 'BOX' | 'UNIT';
  discount?: number;
  discountType?: 'FLAT' | 'PERCENT';
  taxRatePercent?: number;
  productName?: string;
  unit?: string;
}

export interface CreateSaleInput {
  clientTxId?: string;
  storeId?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  doctorName?: string;
  items: CartItemInput[];
  overallDiscount?: number;
  overallDiscountType?: 'FLAT' | 'PERCENT';
  paymentMethod?: 'CASH' | 'DIGITAL' | 'CREDIT';
  notes?: string;
}

export interface SaleItemData {
  id: string;
  productId: string;
  productName: string;
  genericName?: string | null;
  barcode?: string | null;
  category?: string;
  unit: string;
  batchNumber: string;
  expiryDate?: string;
  quantity: number;
  returnedQuantity?: number;
  maxReturnable?: number;
  unitPrice: number;
  discount: number;
  discountType?: 'FLAT' | 'PERCENT';
  taxCode?: string | null;
  taxRate?: number;
  taxApplied: number;
  lineTotal: number;
}

export interface SaleReturnSummary {
  id: string;
  returnNumber: string;
  reason: string;
  notes?: string | null;
  refundAmount: number;
  refundMethod: string;
  createdAt: string;
  processedBy: string;
  itemsCount: number;
}

export interface SaleDetailResponse {
  id: string;
  receiptNumber: string;
  totalAmount: number;
  discountAmount: number;
  taxAmount: number;
  totalRefunded?: number;
  netAmount?: number;
  isFullyReturned?: boolean;
  isPartiallyReturned?: boolean;
  status: string;
  doctorName?: string | null;
  createdAt: string;
  customer?: {
    id: string;
    name: string;
    phone?: string | null;
    address?: string | null;
    creditBalance?: number;
  } | null;
  user?: {
    id: string;
    name: string;
    email: string;
  };
  store?: {
    id: string;
    name: string;
    address?: string | null;
    currency?: string;
    taxRate?: number;
    receiptFooter?: string | null;
    logoUrl?: string | null;
    tenantName?: string;
  };
  payment?: {
    method: string;
    amount: number;
    status: string;
  } | null;
  returns?: SaleReturnSummary[];
  items: SaleItemData[];
}

export interface SaleResponse {
  id: string;
  storeId?: string;
  receiptNumber: string;
  totalAmount: number;
  discountAmount: number;
  taxAmount: number;
  subtotal: number;
  status: string;
  createdAt: string;
  customerName?: string | null;
  customer?: {
    id: string;
    name: string;
    phone?: string | null;
  } | null;
  cashierName?: string;
  user?: {
    id?: string;
    name: string;
    email?: string;
  } | null;
  doctorName?: string | null;
  paymentMethod: string;
  itemsCount: number;
  items?: SaleItemData[];
  totalRefunded?: number;
  isFullyReturned?: boolean;
  isPartiallyReturned?: boolean;
  returnsCount?: number;
}

export interface CreateReturnItemInput {
  saleItemId: string;
  quantity: number;
}

export interface CreateReturnInput {
  saleId: string;
  reason: string;
  notes?: string;
  refundMethod?: 'CASH' | 'CREDIT' | 'DIGITAL';
  items: CreateReturnItemInput[];
}

export interface ReturnItemDetail {
  id: string;
  quantity: number;
  unitPrice: number;
  refundAmount: number;
  saleItem: {
    id: string;
    productId: string;
    quantity: number;
    unitPrice: number;
    discount: number;
    taxApplied: number;
    product: {
      id: string;
      name: string;
      barcode?: string | null;
      genericName?: string | null;
    };
    batch: {
      id: string;
      batchNumber: string;
      expiryDate: string;
    };
  };
}

export interface ReturnRecord {
  id: string;
  tenantId: string;
  saleId: string;
  processedByUserId: string;
  returnNumber: string;
  reason: string;
  notes?: string | null;
  refundAmount: number;
  refundMethod: string;
  createdAt: string;
  updatedAt: string;
  sale: {
    id: string;
    receiptNumber: string;
    totalAmount: number;
    createdAt: string;
    customer?: {
      id: string;
      name: string;
      phone?: string | null;
    } | null;
    store?: {
      id: string;
      name: string;
    } | null;
  };
  processedByUser: {
    id: string;
    name: string;
    email: string;
  };
  returnItems: ReturnItemDetail[];
}

export interface QueryReturnsParams {
  storeId?: string;
  search?: string;
  refundMethod?: string;
  page?: number;
  limit?: number;
}

export interface ReturnsSummaryMetrics {
  totalReturns: number;
  totalRefundAmount: number;
  totalUnitsRestocked: number;
  todayReturnsCount: number;
}

export interface ReturnsListResponse {
  data: ReturnRecord[];
  summary?: ReturnsSummaryMetrics;
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export function sanitizeSalePayload(payload: CreateSaleInput): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {
    storeId: payload.storeId,
    customerId: payload.customerId,
    customerName: payload.customerName,
    customerPhone: payload.customerPhone,
    doctorName: payload.doctorName,
    overallDiscount: payload.overallDiscount,
    overallDiscountType: payload.overallDiscountType,
    paymentMethod: payload.paymentMethod,
    notes: payload.notes,
    items: payload.items.map((item) => {
      const lineItem: Record<string, unknown> = {
        productId: item.productId,
        quantity: item.quantity,
      };
      if (item.unitPrice !== undefined) lineItem.unitPrice = item.unitPrice;
      if (item.unitType !== undefined) lineItem.unitType = item.unitType;
      if (item.discount !== undefined) lineItem.discount = item.discount;
      if (item.discountType !== undefined) lineItem.discountType = item.discountType;
      if (item.taxRatePercent !== undefined) lineItem.taxRatePercent = item.taxRatePercent;
      return lineItem;
    }),
  };

  if (payload.clientTxId) {
    sanitized.clientTxId = payload.clientTxId;
  }
  return sanitized;
}

export const salesApi = {
  createSale: async (payload: CreateSaleInput) => {
    const cleanPayload = sanitizeSalePayload(payload);
    try {
      const response = await apiClient.post('/sales', cleanPayload);
      return response.data;
    } catch (err: any) {
      const errMsg = err?.response?.data?.message;
      const isClientTxIdError =
        err?.response?.status === 400 &&
        (typeof errMsg === 'string'
          ? errMsg.includes('clientTxId')
          : Array.isArray(errMsg) && errMsg.some((m: string) => typeof m === 'string' && m.includes('clientTxId')));

      if (isClientTxIdError) {
        // Backward-compatibility fallback for older server versions that don't whitelist clientTxId
        const { clientTxId: _, ...legacyPayload } = cleanPayload;
        const response = await apiClient.post('/sales', legacyPayload);
        return response.data;
      }
      throw err;
    }
  },

  getRecentSales: async (limit: number = 20, storeId?: string) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (storeId) params.append('storeId', storeId);
    const response = await apiClient.get(`/sales/recent?${params.toString()}`);
    return response.data;
  },

  getSaleById: async (saleId: string) => {
    const response = await apiClient.get(`/sales/${saleId}`);
    return response.data as { success: boolean; sale: SaleDetailResponse; message?: string };
  },

  voidSale: async (saleId: string, reason?: string) => {
    const response = await apiClient.post(`/sales/${saleId}/void`, { reason });
    return response.data;
  },

  createReturn: async (payload: CreateReturnInput): Promise<ReturnRecord> => {
    const response = await apiClient.post('/sales/returns', payload);
    return response.data;
  },

  getReturns: async (params?: QueryReturnsParams): Promise<ReturnsListResponse> => {
    const query = new URLSearchParams();
    if (params?.storeId) query.append('storeId', params.storeId);
    if (params?.search) query.append('search', params.search);
    if (params?.refundMethod && params.refundMethod !== 'ALL') {
      query.append('refundMethod', params.refundMethod);
    }
    if (params?.page) query.append('page', String(params.page));
    if (params?.limit) query.append('limit', String(params.limit));

    const response = await apiClient.get(`/sales/returns?${query.toString()}`);
    return response.data;
  },

  getReturnById: async (returnId: string): Promise<ReturnRecord> => {
    const response = await apiClient.get(`/sales/returns/${returnId}`);
    return response.data;
  },

  sendDigitalInvoice: async (saleId: string, phone?: string) => {
    const response = await apiClient.post(`/sales/${saleId}/send-digital-invoice`, { phone });
    return response.data as {
      success: boolean;
      channel: string;
      recipient: string;
      messageText: string;
      directWhatsAppUrl?: string;
      status: string;
      message: string;
    };
  },
};
