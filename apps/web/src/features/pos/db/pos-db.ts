import Dexie, { type Table } from 'dexie';
import { getSessionIdentity } from '@/lib/session-identity';

export interface OfflineSaleItemPayload {
  productId: string;
  quantity: number;
  unitPrice: number;
  unitType?: 'BOX' | 'UNIT';
  discount?: number;
  discountType?: 'FLAT' | 'PERCENT';
  taxRatePercent?: number;
  productName?: string;
  unit?: string;
}

export interface OfflinePrescriptionAssociation {
  prescriptionId: string;
  notes: string;
  items: Array<{
    itemId: string;
    quantityDispensed: number;
  }>;
}

export interface OfflineSalePayload {
  clientTxId?: string;
  storeId?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  doctorName?: string;
  paymentMethod: 'CASH' | 'DIGITAL' | 'CREDIT';
  overallDiscount?: number;
  overallDiscountType?: 'FLAT' | 'PERCENT';
  items: OfflineSaleItemPayload[];
  prescriptionAssociation?: OfflinePrescriptionAssociation;
}

export interface OfflineSaleRecord {
  id?: number;
  localReceiptNumber: string;
  clientTxId?: string;
  payload: OfflineSalePayload;
  totals: {
    subtotal: number;
    totalDiscount: number;
    taxTotal: number;
    grandTotal: number;
  };
  deductions?: Record<string, number>;
  deductionMode?: 'legacy' | 'dual';
  status: 'pending_sync' | 'synced' | 'conflict';
  errorReason?: string;
  conflictDetails?: {
    reason: string;
    conflictingProduct?: string;
    requestedQty?: number;
    availableQty?: number;
    resolution?: 'OVERRIDE_ADJUST' | 'CANCEL';
  };
  createdAt: string;
  syncedAt?: string;
  serverId?: string;
}

export interface LocalBatchRecord {
  id: string;
  batchNumber: string;
  expiryDate: string;
  costPrice: number;
  sellPrice: number;
  quantityRemaining: number;
  looseUnitsRemaining?: number;
}

export interface LocalProductRecord {
  id: string;
  tenantId: string;
  name: string;
  genericName?: string | null;
  category: string;
  unit: string;
  barcode?: string | null;
  isControlledSubstance: boolean;
  isActive: boolean;
  lowStockThreshold: number;
  attributes: Record<string, unknown>;
  totalStock: number;
  sellableStock?: number;
  expiredStock?: number;
  looseUnitsRemaining?: number;
  sellableLooseUnitsRemaining?: number;
  latestSellPrice?: number | null;
  latestCostPrice?: number | null;
  nearestExpiryDate?: string | null;
  batches?: LocalBatchRecord[];
  updatedAt: string;
}

export interface LocalCustomerRecord {
  id: string;
  name: string;
  phone?: string | null;
  creditBalance: number;
}

export interface SyncMetadataRecord {
  key: string;
  lastSyncedAt: string;
  recordCount: number;
  scope?: string;
}

export class DispencoPosDatabase extends Dexie {
  offlineSales!: Table<OfflineSaleRecord, number>;
  localProducts!: Table<LocalProductRecord, string>;
  localCustomers!: Table<LocalCustomerRecord, string>;
  syncMetadata!: Table<SyncMetadataRecord, string>;

  constructor(name: string) {
    super(name);

    this.version(1).stores({
      offlineSales: '++id, localReceiptNumber, status, createdAt',
    });

    this.version(2).stores({
      offlineSales: '++id, localReceiptNumber, clientTxId, status, createdAt',
      localProducts:
        'id, name, genericName, category, barcode, isControlledSubstance, totalStock, updatedAt',
      localCustomers: 'id, name, phone, creditBalance',
      syncMetadata: 'key, lastSyncedAt',
    });
  }
}

const sessionDatabases = new Map<string, DispencoPosDatabase>();

/** Only verified identity selects a cache; never infer ownership of legacy data. */
export function getPosDatabase(): DispencoPosDatabase {
  const user = getSessionIdentity();
  if (!user) throw new Error('A verified session is required for offline data');
  const name = `DispencoPosDatabase:${encodeURIComponent(user.tenantId)}:${encodeURIComponent(user.id)}`;
  let database = sessionDatabases.get(name);
  if (!database) {
    database = new DispencoPosDatabase(name);
    sessionDatabases.set(name, database);
  }
  return database;
}

export function assertActivePosDatabase(database: DispencoPosDatabase) {
  if (database !== getPosDatabase())
    throw new Error('Your session changed. Please reopen the POS counter.');
}

/**
 * Generate a unique local receipt identifier for offline transactions
 */
export function generateLocalReceiptNumber(): string {
  const timestamp = Date.now().toString().slice(-6);
  const random = Math.floor(1000 + Math.random() * 9000);
  return `OFFLINE-${timestamp}-${random}`;
}

/**
 * Generate a client transaction UUID for idempotency
 */
export function generateClientTxId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `tx-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
