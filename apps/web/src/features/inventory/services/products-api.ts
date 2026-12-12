import { apiClient } from '@/lib/api';

export interface ProductData {
  id: string;
  tenantId: string;
  name: string;
  genericName?: string | null;
  category: string;
  unit: string;
  barcode?: string | null;
  images: string[];
  taxCode?: string | null;
  isControlledSubstance: boolean;
  isActive: boolean;
  lowStockThreshold: number;
  attributes: Record<string, unknown>;
  totalStock?: number;
  sellableStock?: number;
  expiredStock?: number;
  looseUnitsRemaining?: number;
  sellableLooseUnitsRemaining?: number;
  totalLooseUnits?: number;
  sellableLooseUnits?: number;
  batchCount?: number;
  expiredBatchCount?: number;
  nearExpiryBatchCount?: number;
  latestSellPrice?: number | null;
  latestCostPrice?: number | null;
  nearestExpiryDate?: string | null;
  batches?: BatchData[];
  createdAt: string;
  updatedAt: string;
}

export interface BatchData {
  id: string;
  batchNumber: string;
  expiryDate: string;
  costPrice: number;
  sellPrice: number;
  quantityReceived: number;
  quantityRemaining: number;
  looseUnitsRemaining?: number;
  daysUntilExpiry: number;
  isExpired: boolean;
  isNearExpiry: boolean;
  createdAt: string;
  mfgDate?: string | null;
  vendorName?: string | null;
  purchaseInvoiceNumber?: string | null;
  purchaseInvoiceDate?: string | null;
  rackNumber?: string | null;
}

export interface CreateProductPayload {
  name: string;
  genericName?: string;
  category: string;
  unit: string;
  barcode?: string;
  images?: string[];
  taxCode?: string;
  isControlledSubstance?: boolean;
  lowStockThreshold?: number;
  attributes?: Record<string, unknown>;

  // Unified Initial Stock & Batch Fields
  storeId?: string;
  initialStockQuantity?: number;
  expiryDate?: string;
  costPrice?: number;
  sellPrice?: number;
  batchNumber?: string;
  rackNumber?: string;
  vendorName?: string;

  // Manufacturing & Purchase Invoice Details
  mfgDate?: string;
  purchaseInvoiceNumber?: string;
  purchaseInvoiceDate?: string;
}

export interface ReceiveStockPayload {
  storeId?: string;
  productId: string;
  quantity: number;
  expiryDate: string;
  costPrice: number;
  sellPrice: number;
  batchNumber?: string;
  rackNumber?: string;
  vendorName?: string;
  mfgDate?: string;
  purchaseInvoiceNumber?: string;
  purchaseInvoiceDate?: string;
}

export interface UpdateProductPayload extends Partial<CreateProductPayload> {
  isActive?: boolean;
  isPriority?: boolean;
}

export interface QueryProductsParams {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  stockStatus?: string;
  isControlledSubstance?: boolean;
  isActive?: boolean;
  storeId?: string;
  inStockOnly?: boolean;
}

export interface PaginatedProductsResponse {
  success: boolean;
  data: ProductData[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage?: boolean;
    hasPrevPage?: boolean;
  };
}

export const productsApi = {
  async createProduct(
    payload: CreateProductPayload,
  ): Promise<{ success: boolean; data: ProductData; message?: string }> {
    const { data } = await apiClient.post('/products', payload);
    return data;
  },

  async getProducts(params?: QueryProductsParams): Promise<PaginatedProductsResponse> {
    const { data } = await apiClient.get('/products', { params });
    return data;
  },

  async getProductById(id: string, storeId?: string): Promise<{ success: boolean; data: ProductData }> {
    const { data } = await apiClient.get(`/products/${id}`, {
      params: storeId ? { storeId } : undefined,
    });
    return data;
  },

  async updateProduct(
    id: string,
    payload: UpdateProductPayload,
  ): Promise<{ success: boolean; data: ProductData; message?: string }> {
    const { data } = await apiClient.patch(`/products/${id}`, payload);
    return data;
  },

  async deleteProduct(
    id: string,
  ): Promise<{ success: boolean; data: ProductData; message?: string }> {
    const { data } = await apiClient.delete(`/products/${id}`);
    return data;
  },

  // Stock Receive & Batch APIs
  async receiveStock(payload: ReceiveStockPayload): Promise<{
    success: boolean;
    message: string;
    batch: {
      id: string;
      batchNumber: string;
      quantityReceived: number;
      quantityRemaining: number;
      costPrice: number;
      sellPrice: number;
      expiryDate: string;
    };
    product: {
      id: string;
      name: string;
      totalStock: number;
    };
  }> {
    const { data } = await apiClient.post('/inventory/receive', payload);
    return data;
  },

  async getProductBatches(productId: string, storeId?: string): Promise<{
    product: {
      id: string;
      name: string;
      category: string;
      unit: string;
      totalStock: number;
    };
    batches: BatchData[];
  }> {
    const { data } = await apiClient.get(`/inventory/products/${productId}/batches`, {
      params: storeId ? { storeId } : undefined,
    });
    return data;
  },

  async updateBatch(
    batchId: string,
    payload: {
      batchNumber?: string;
      expiryDate?: string;
      costPrice?: number;
      sellPrice?: number;
      quantityRemaining?: number;
      quantityReceived?: number;
      mfgDate?: string;
      vendorName?: string;
      purchaseInvoiceNumber?: string;
      purchaseInvoiceDate?: string;
      rackNumber?: string;
    },
  ): Promise<{ success: boolean; message: string; batch: BatchData }> {
    const { data } = await apiClient.patch(`/inventory/batches/${batchId}`, payload);
    return data;
  },

  async adjustBatchStock(
    batchId: string,
    payload: {
      newQuantity: number;
      reason: 'DAMAGED' | 'EXPIRED_WRITEOFF' | 'RECOUNT' | 'OTHER';
      notes?: string;
    },
  ): Promise<{
    success: boolean;
    message: string;
    batch: { id: string; batchNumber: string; oldQuantity: number; newQuantity: number; difference: number };
    auditLogId: string;
  }> {
    const { data } = await apiClient.post(`/inventory/batches/${batchId}/adjust`, payload);
    return data;
  },

  async getInventoryAggregation(params?: {
    storeId?: string;
    inStockOnly?: boolean;
    lowStockOnly?: boolean;
    expiringSoonOnly?: boolean;
    priorityOnly?: boolean;
    unstockedOnly?: boolean;
    expiryAlertDays?: number;
    lowStockThreshold?: number;
    search?: string;
  }): Promise<{
    totalProducts: number;
    summary: {
      totalCatalogItems: number;
      stockedCount: number;
      unstockedCount: number;
      priorityUnstockedCount: number;
      completionPercentage: number;
      totalPurchaseCost: number;
      totalRetailValue: number;
      totalPotentialProfit: number;
      potentialMarginPercent: number;
      totalStockUnits: number;
      outOfStockCount: number;
      lowStockCount: number;
      expiringSoonCount: number;
      priorityCount: number;
    };
    products: Array<{
      id: string;
      name: string;
      genericName: string | null;
      category: string;
      unit: string;
      barcode: string | null;
      lowStockThreshold: number;
      totalStock: number;
      totalPurchaseCost?: number;
      totalRetailValue?: number;
      avgCostPrice?: number;
      avgSellPrice?: number;
      batchCount: number;
      earliestBatchNumber: string | null;
      earliestExpiryDate: string | null;
      daysUntilEarliestExpiry: number | null;
      isOutofStock: boolean;
      isLowStock: boolean;
      isExpiringSoon: boolean;
      isPriority: boolean;
      vendorName?: string | null;
      manufacturer?: string | null;
    }>;
  }> {
    const { data } = await apiClient.get('/inventory/aggregation', { params });
    return data;
  },

  async lookupByBarcode(barcode: string, storeId?: string): Promise<{
    success: boolean;
    product: ProductData;
    batches: BatchData[];
  }> {
    const { data } = await apiClient.get(`/inventory/barcode/${encodeURIComponent(barcode)}`, {
      params: storeId ? { storeId } : undefined,
    });
    return data;
  },

  async getExpiryRiskForecast(params?: {
    storeId?: string;
    timeframeDays?: number;
    riskFilter?: string;
    search?: string;
    limit?: number;
  }): Promise<ExpiryRiskForecastResponse> {
    const { data } = await apiClient.get('/inventory/expiry-risk-forecast', { params });
    return data;
  },
};

export type RiskLevel =
  | 'EXPIRED'
  | 'CRITICAL_UNSOLD'
  | 'CRITICAL_NO_SALES'
  | 'HIGH_RISK'
  | 'MODERATE_RISK'
  | 'TIGHT_WINDOW'
  | 'STAGNANT'
  | 'SAFE';

export type ActionRecommendation =
  | 'IMMEDIATE_QUARANTINE_OR_WRITEOFF'
  | 'AGGRESSIVE_MARKDOWN_NOW'
  | 'MARKDOWN_OR_VENDOR_RETURN'
  | 'APPLY_DISCOUNT_OR_BUNDLE'
  | 'PRIORITIZE_POS_PLACEMENT'
  | 'PUSH_PROMOTION_OR_TRANSFER'
  | 'MONITOR_VELOCITY'
  | 'MONITOR_SALES_TREND'
  | 'ON_TRACK_NO_ACTION';

export interface ExpiryRiskBatchItem {
  id: string;
  batchNumber: string;
  storeId: string;
  storeName: string;
  productId: string;
  productName: string;
  genericName: string | null;
  category: string;
  unit: string;
  barcode: string | null;
  costPrice: number;
  sellPrice: number;
  quantityReceived: number;
  quantityRemaining: number;
  expiryDate: string;
  daysUntilExpiry: number;
  isExpired: boolean;
  dailySalesVelocity: number;
  totalUnitsSoldInTimeframe: number;
  timeframeDays: number;
  estimatedDaysToDeplete: number | null;
  depletionDate: string | null;
  projectedSoldBeforeExpiry: number;
  projectedUnsoldQuantity: number;
  projectedLossAmount: number;
  projectedRetailLossAmount: number;
  riskScore: number;
  riskLevel: RiskLevel;
  actionRecommendation: ActionRecommendation;
  actionSummary: string;
}

export interface ExpiryRiskForecastResponse {
  timeframeDays: number;
  summary: {
    totalBatchesAnalyzed: number;
    totalUnitsAtRisk: number;
    totalCapitalAtRisk: number;
    totalRetailPotentialLoss: number;
    criticalBatchesCount: number;
    highRiskBatchesCount: number;
    moderateRiskBatchesCount: number;
    tightWindowCount: number;
    stagnantBatchesCount: number;
    safeBatchesCount: number;
  };
  batches: ExpiryRiskBatchItem[];
}

