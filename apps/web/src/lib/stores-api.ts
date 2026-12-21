import { apiClient } from './api';

export interface StoreCounts {
  sales: number;
  batches: number;
  purchaseOrders: number;
  outgoingTransfers: number;
  incomingTransfers: number;
  prescriptions: number;
}

export interface StoreData {
  id: string;
  tenantId: string;
  name: string;
  address?: string | null;
  currency: string;
  taxRate: number;
  receiptFooter?: string | null;
  expiryAlertDays?: number | null;
  isActive: boolean;
  canPermanentlyDelete?: boolean;
  _count?: StoreCounts;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateStorePayload {
  name: string;
  address?: string;
  currency?: string;
  taxRate?: number;
  receiptFooter?: string;
  expiryAlertDays?: number;
}

export interface UpdateStorePayload {
  name?: string;
  address?: string;
  currency?: string;
  taxRate?: number;
  receiptFooter?: string;
  expiryAlertDays?: number;
  isActive?: boolean;
}

export interface ChainStoreSummary {
  id: string;
  name: string;
  address?: string | null;
  currency: string;
  taxRate: number;
  receiptFooter?: string | null;
  expiryAlertDays: number;
  salesToday: number;
  salesCountToday: number;
  salesMonth: number;
  salesCountMonth: number;
  activeBatchesCount: number;
  totalUnitsInStock: number;
  inventoryCostValue: number;
  retailValue: number;
  lowStockCount: number;
  pendingTransfers: number;
}

export interface ChainOverviewData {
  totalStoresCount: number;
  consolidated: {
    totalSalesToday: number;
    totalSalesMonth: number;
    totalInventoryCostValue: number;
    totalRetailValue: number;
    totalLowStockCount: number;
    totalPendingTransfers: number;
  };
  stores: ChainStoreSummary[];
}

export interface BulkPricePushPayload {
  productId?: string;
  category?: string;
  newSellPrice?: number;
  percentageAdjustment?: number;
  targetStoreIds?: string[];
  reason?: string;
}

export interface BroadcastSettingPayload {
  targetStoreIds?: string[];
  taxRate?: number;
  receiptFooter?: string;
  expiryAlertDays?: number;
}

export const storesApi = {
  async createStore(payload: CreateStorePayload): Promise<{ success: boolean; data: StoreData; message?: string }> {
    const { data } = await apiClient.post('/stores', payload);
    return data;
  },

  async getStores(options?: {
    includeArchived?: boolean;
  }): Promise<{ success: boolean; data: StoreData[]; total: number }> {
    const { data } = await apiClient.get('/stores', {
      params: options?.includeArchived ? { includeArchived: 'true' } : undefined,
    });
    return data;
  },

  async updateStore(
    id: string,
    payload: UpdateStorePayload,
  ): Promise<{ success: boolean; data: StoreData; message?: string }> {
    const { data } = await apiClient.patch(`/stores/${id}`, payload);
    return data;
  },

  async deleteStore(
    id: string,
    options?: { permanent?: boolean },
  ): Promise<{ success: boolean; message?: string }> {
    const { data } = await apiClient.delete(`/stores/${id}`, {
      params: options?.permanent ? { permanent: 'true' } : undefined,
    });
    return data;
  },

  async getChainOverview(): Promise<{ success: boolean; data: ChainOverviewData }> {
    const { data } = await apiClient.get('/stores/chain/overview');
    return data;
  },

  async bulkPricePush(payload: BulkPricePushPayload): Promise<{
    success: boolean;
    data: {
      updatedBatchesCount: number;
      affectedStoresCount: number;
      storeNames: string[];
      reason: string;
    };
    message: string;
  }> {
    const { data } = await apiClient.post('/stores/chain/bulk-price-push', payload);
    return data;
  },

  async broadcastSetting(payload: BroadcastSettingPayload): Promise<{
    success: boolean;
    data: {
      updatedStoresCount: number;
      storeNames: string[];
    };
    message: string;
  }> {
    const { data } = await apiClient.post('/stores/chain/broadcast-setting', payload);
    return data;
  },
};
