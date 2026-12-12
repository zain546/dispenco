import {
  getPosDatabase,
  assertActivePosDatabase,
  LocalProductRecord,
  LocalCustomerRecord,
  OfflineSalePayload,
  OfflineSaleRecord,
  generateLocalReceiptNumber,
  generateClientTxId,
} from '../db/pos-db';
import { productsApi, ProductData } from '@/features/inventory/services/products-api';
import { customersApi } from '@/features/customers/services/customers-api';
import { salesApi, SaleResponse } from '@/features/sales/services/sales-api';
import { prescriptionsApi } from '@/features/prescriptions/services/prescriptions-api';
import { toast } from 'sonner';

export interface LocalSyncStatus {
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  cachedProductsCount: number;
  pendingSalesCount: number;
  conflictSalesCount: number;
}

function resolveCurrentSellableStock(prod: LocalProductRecord): number {
  if (Array.isArray(prod.batches) && prod.batches.length > 0) {
    const now = Date.now();
    const liveBatchSellable = prod.batches.reduce((sum, b) => {
      if (b.quantityRemaining > 0 && new Date(b.expiryDate).getTime() > now) {
        return sum + b.quantityRemaining;
      }
      return sum;
    }, 0);
    return prod.sellableStock !== undefined
      ? Math.min(Math.max(0, prod.sellableStock), liveBatchSellable)
      : liveBatchSellable;
  }
  if (prod.sellableStock !== undefined) {
    return Math.max(0, prod.sellableStock);
  }
  if (prod.nearestExpiryDate && new Date(prod.nearestExpiryDate).getTime() <= Date.now()) {
    return 0;
  }
  return Math.max(0, prod.totalStock);
}

function resolveCurrentSellableLoose(prod: LocalProductRecord): number {
  if (Array.isArray(prod.batches) && prod.batches.length > 0) {
    const now = Date.now();
    return prod.batches.reduce((sum, b) => {
      if ((b.looseUnitsRemaining ?? 0) > 0 && new Date(b.expiryDate).getTime() > now) {
        return sum + (b.looseUnitsRemaining ?? 0);
      }
      return sum;
    }, 0);
  }
  if (prod.nearestExpiryDate && new Date(prod.nearestExpiryDate).getTime() <= Date.now()) {
    return 0;
  }
  return Math.max(0, prod.sellableLooseUnitsRemaining ?? 0);
}

function adjustLocalBatchesDualFefo(
  batches: LocalProductRecord['batches'],
  packsDelta: number,
  looseUnitsDelta: number,
  packSize: number,
): LocalProductRecord['batches'] {
  if (!Array.isArray(batches) || batches.length === 0) return batches;
  const now = Date.now();
  const safePack = packSize > 0 ? packSize : 1;
  const cloned = batches.map((b) => ({ ...b, looseUnitsRemaining: b.looseUnitsRemaining ?? 0 }));

  if (packsDelta < 0) {
    let packsToTake = Math.abs(packsDelta);
    for (const batch of cloned) {
      if (packsToTake <= 0) break;
      if (batch.quantityRemaining > 0 && new Date(batch.expiryDate).getTime() > now) {
        const take = Math.min(batch.quantityRemaining, packsToTake);
        batch.quantityRemaining -= take;
        packsToTake -= take;
      }
    }
  } else if (packsDelta > 0) {
    const firstValid = cloned.find((b) => new Date(b.expiryDate).getTime() > now);
    if (firstValid) {
      firstValid.quantityRemaining += packsDelta;
    }
  }

  if (looseUnitsDelta < 0) {
    let unitsToTake = Math.abs(looseUnitsDelta);
    for (const batch of cloned) {
      if (unitsToTake <= 0) break;
      if (new Date(batch.expiryDate).getTime() <= now) continue;
      const looseAvail = batch.looseUnitsRemaining ?? 0;
      const totalUnitsAvail = batch.quantityRemaining * safePack + looseAvail;
      if (totalUnitsAvail <= 0) continue;

      const take = Math.min(totalUnitsAvail, unitsToTake);
      if (take <= looseAvail) {
        batch.looseUnitsRemaining = looseAvail - take;
      } else {
        const needSealed = take - looseAvail;
        const packsBroken = Math.ceil(needSealed / safePack);
        batch.quantityRemaining = Math.max(0, batch.quantityRemaining - packsBroken);
        batch.looseUnitsRemaining = packsBroken * safePack - needSealed;
      }
      unitsToTake -= take;
    }
  } else if (looseUnitsDelta > 0) {
    const firstValid = cloned.find((b) => new Date(b.expiryDate).getTime() > now);
    if (firstValid) {
      const totalLoose = (firstValid.looseUnitsRemaining ?? 0) + looseUnitsDelta;
      if (safePack > 1) {
        firstValid.quantityRemaining += Math.floor(totalLoose / safePack);
        firstValid.looseUnitsRemaining = totalLoose % safePack;
      } else {
        firstValid.quantityRemaining += totalLoose;
        firstValid.looseUnitsRemaining = 0;
      }
    }
  }

  return cloned;
}

const CATALOG_SYNC_TTL_MS = 5 * 60 * 1000; // 5 minutes freshness window

export const posLocalDataService = {
  /**
   * 1. Pull latest server catalog and persist into local IndexedDB
   */
  async syncCatalogToLocal(
    storeId?: string,
    options?: { force?: boolean },
  ): Promise<{ count: number; timestamp: string }> {
    const posDb = getPosDatabase();
    const storeMetaKey = `catalog_sync:${storeId || 'all'}`;
    try {
      if (!options?.force) {
        const [installedScope, localCount] = await Promise.all([
          posDb.syncMetadata.get('installed_catalog_scope'),
          posDb.localProducts.count(),
        ]);
        if (
          installedScope?.scope === storeMetaKey &&
          installedScope?.lastSyncedAt &&
          localCount > 0 &&
          Date.now() - new Date(installedScope.lastSyncedAt).getTime() < CATALOG_SYNC_TTL_MS
        ) {
          return {
            count: installedScope.recordCount || localCount,
            timestamp: installedScope.lastSyncedAt,
          };
        }
      }

      const [productsRes, customersRes] = await Promise.all([
        productsApi.getProducts({ storeId, limit: 1000 }),
        customersApi.getCustomers({ limit: 500 }).catch(() => ({ data: [] })),
      ]);

      const now = new Date().toISOString();
      const products: ProductData[] = productsRes?.data || [];
      const customers = customersRes?.data || [];

      // Preserve local barcodes that may have been linked offline
      const existingLocalProducts = await posDb.localProducts.toArray();
      const localBarcodeMap = new Map<string, string>();
      for (const lp of existingLocalProducts) {
        if (lp.barcode) {
          localBarcodeMap.set(lp.id, lp.barcode);
        }
      }

      // Map to LocalProductRecord
      const localProductRecords: LocalProductRecord[] = products.map((p) => ({
        id: p.id,
        tenantId: p.tenantId,
        name: p.name,
        genericName: p.genericName || null,
        category: p.category,
        unit: p.unit,
        barcode: p.barcode || localBarcodeMap.get(p.id) || null,
        isControlledSubstance: Boolean(p.isControlledSubstance),
        isActive: p.isActive,
        lowStockThreshold: p.lowStockThreshold || 10,
        attributes: (p.attributes as Record<string, unknown>) || {},
        totalStock: p.totalStock !== undefined ? p.totalStock : 0,
        sellableStock: p.sellableStock !== undefined ? p.sellableStock : (p.totalStock ?? 0),
        expiredStock: p.expiredStock !== undefined ? p.expiredStock : 0,
        looseUnitsRemaining: p.looseUnitsRemaining ?? 0,
        sellableLooseUnitsRemaining: p.sellableLooseUnitsRemaining ?? 0,
        latestSellPrice: p.latestSellPrice ?? null,
        latestCostPrice: p.latestCostPrice ?? null,
        nearestExpiryDate: p.nearestExpiryDate || null,
        batches: (p.batches || []).map((b) => ({
          id: b.id,
          batchNumber: b.batchNumber,
          expiryDate: b.expiryDate,
          sellPrice: b.sellPrice,
          costPrice: b.costPrice,
          quantityRemaining: b.quantityRemaining,
          looseUnitsRemaining: b.looseUnitsRemaining ?? 0,
        })),
        updatedAt: p.updatedAt || now,
      }));

      // Map to LocalCustomerRecord
      const localCustomerRecords: LocalCustomerRecord[] = customers.map((c: any) => ({
        id: c.id,
        name: c.name,
        phone: c.phone || null,
        creditBalance: Number(c.creditBalance) || 0,
      }));

      // Transactional bulk overwrite in IndexedDB
      await posDb.transaction(
        'rw',
        [posDb.localProducts, posDb.localCustomers, posDb.syncMetadata],
        async () => {
          await posDb.localProducts.clear();
          await posDb.localProducts.bulkPut(localProductRecords);

          await posDb.localCustomers.clear();
          await posDb.localCustomers.bulkPut(localCustomerRecords);

          await posDb.syncMetadata.bulkPut([
            {
              key: 'catalog_sync',
              lastSyncedAt: now,
              recordCount: localProductRecords.length,
            },
            {
              key: storeMetaKey,
              lastSyncedAt: now,
              recordCount: localProductRecords.length,
            },
            {
              key: 'installed_catalog_scope',
              lastSyncedAt: now,
              recordCount: localProductRecords.length,
              scope: storeMetaKey,
            },
          ]);
        },
      );

      return { count: localProductRecords.length, timestamp: now };
    } catch (err: unknown) {
      console.warn('Background catalog sync to local IndexedDB failed:', err);
      throw err;
    }
  },

  /**
   * 2. Local-First Product Search: instantaneous queries directly from IndexedDB
   */
  async searchLocalProducts(query: string): Promise<ProductData[]> {
    const posDb = getPosDatabase();
    const q = (query || '').trim().toLowerCase();
    if (!q) {
      const records = await posDb.localProducts.limit(30).toArray();
      return records as unknown as ProductData[];
    }

    // 1. Exact or prefix barcode match
    const barcodeMatches = await posDb.localProducts
      .where('barcode')
      .startsWithIgnoreCase(q)
      .toArray();

    // 2. Name & Generic Formula substring match with cursor-limited search
    const textMatches = await posDb.localProducts
      .filter((p) => {
        const name = p.name?.toLowerCase() || '';
        const gen = p.genericName?.toLowerCase() || '';
        return name.includes(q) || gen.includes(q);
      })
      .limit(30)
      .toArray();

    // Merge and deduplicate
    const combined = Array.from(
      new Map([...barcodeMatches, ...textMatches].map((p) => [p.id, p])).values(),
    );

    return combined.slice(0, 30) as unknown as ProductData[];
  },

  /**
   * 3. Local-First Barcode lookup
   */
  async getLocalProductByBarcode(barcode: string): Promise<ProductData | null> {
    const posDb = getPosDatabase();
    const clean = barcode.trim();
    if (!clean) return null;

    const found = await posDb.localProducts.where('barcode').equals(clean).first();
    return (found as unknown as ProductData) || null;
  },

  /**
   * 3b. Update or link a barcode to a local product in IndexedDB for immediate offline scans
   */
  async updateLocalProductBarcode(productId: string, barcode: string): Promise<ProductData | null> {
    const posDb = getPosDatabase();
    const clean = barcode.trim();
    if (!clean) return null;

    return await posDb.transaction('rw', posDb.localProducts, async () => {
      const prod = await posDb.localProducts.get(productId);
      if (!prod) return null;
      await posDb.localProducts.update(productId, {
        barcode: clean,
        updatedAt: new Date().toISOString(),
      });
      return { ...prod, barcode: clean } as unknown as ProductData;
    });
  },

  /**
   * 3c. Local-First Customer Search: instantaneous query directly from IndexedDB (<2ms latency)
   */
  async searchLocalCustomers(query: string): Promise<LocalCustomerRecord[]> {
    const posDb = getPosDatabase();
    const q = (query || '').trim().toLowerCase();
    if (!q) {
      return await posDb.localCustomers.limit(10).toArray();
    }

    // 1. Phone match (exact or prefix match via index)
    const phoneMatches = await posDb.localCustomers
      .where('phone')
      .startsWithIgnoreCase(q)
      .toArray();

    // 2. Name or phone substring search
    const textMatches = await posDb.localCustomers
      .filter((c) => {
        const name = c.name?.toLowerCase() || '';
        const phone = c.phone?.toLowerCase() || '';
        return name.includes(q) || phone.includes(q);
      })
      .limit(20)
      .toArray();

    // Merge and deduplicate
    const combined = Array.from(
      new Map([...phoneMatches, ...textMatches].map((c) => [c.id, c])).values(),
    );

    return combined.slice(0, 15);
  },

  /**
   * 3d. Cache or update local customer record in IndexedDB
   */
  async saveLocalCustomer(customer: {
    id: string;
    name: string;
    phone?: string | null;
    creditBalance?: number;
  }): Promise<void> {
    try {
      const posDb = getPosDatabase();
      await posDb.localCustomers.put({
        id: customer.id,
        name: customer.name,
        phone: customer.phone || null,
        creditBalance: Number(customer.creditBalance) || 0,
      });
    } catch (err) {
      console.warn('Failed to save local customer to IndexedDB:', err);
    }
  },

  /**
   * 4. Save local-first sale: saves queue record AND immediately decrements local stock
   */
  async recordLocalSale(
    payload: OfflineSalePayload,
    totals: { subtotal: number; totalDiscount: number; taxTotal: number; grandTotal: number },
  ): Promise<{ sale: SaleResponse; isOffline: boolean }> {
    const posDb = getPosDatabase();
    const localReceiptNumber = generateLocalReceiptNumber();
    const clientTxId = payload.clientTxId || generateClientTxId();
    const createdAt = new Date().toISOString();

    const deductions: Record<string, number> = {};
    for (const item of payload.items) {
      if (item.unitType !== 'UNIT') {
        const qty = Math.max(1, Math.ceil(item.quantity));
        deductions[item.productId] = (deductions[item.productId] || 0) + qty;
      }
    }

    const record: OfflineSaleRecord = {
      localReceiptNumber,
      clientTxId,
      payload: { ...payload, clientTxId },
      totals,
      deductions,
      deductionMode: 'dual',
      status: 'pending_sync',
      createdAt,
    };

    // Save transaction and decrement local product stock atomically in exact payload order
    const id = await posDb.transaction(
      'rw',
      [posDb.offlineSales, posDb.localProducts],
      async () => {
        const recordId = await posDb.offlineSales.add(record);
        const nowMs = Date.now();
        const touchedProducts = new Map<string, LocalProductRecord>();

        for (const item of payload.items) {
          let prod = touchedProducts.get(item.productId);
          if (!prod) {
            prod = await posDb.localProducts.get(item.productId);
            if (!prod) continue;
            prod = {
              ...prod,
              batches: Array.isArray(prod.batches)
                ? prod.batches.map((b) => ({ ...b, looseUnitsRemaining: b.looseUnitsRemaining ?? 0 }))
                : prod.batches,
            };
            touchedProducts.set(item.productId, prod);
          }

          const packSize = Math.max(1, Number((prod.attributes as Record<string, unknown>)?.packSize) || 1);
          const qty = Math.max(1, Math.ceil(item.quantity));
          const packsDelta = item.unitType === 'UNIT' ? 0 : -qty;
          const looseDelta = item.unitType === 'UNIT' ? -qty : 0;

          const updatedBatches = adjustLocalBatchesDualFefo(
            prod.batches,
            packsDelta,
            looseDelta,
            packSize,
          );
          const hasBatches = Array.isArray(updatedBatches) && updatedBatches.length > 0;
          if (hasBatches) {
            prod.batches = updatedBatches;
            prod.sellableStock = updatedBatches!.reduce(
              (s, b) => (new Date(b.expiryDate).getTime() > nowMs ? s + b.quantityRemaining : s),
              0,
            );
            prod.totalStock = updatedBatches!.reduce((s, b) => s + b.quantityRemaining, 0);
            prod.sellableLooseUnitsRemaining = updatedBatches!.reduce(
              (s, b) => (new Date(b.expiryDate).getTime() > nowMs ? s + (b.looseUnitsRemaining ?? 0) : s),
              0,
            );
            prod.looseUnitsRemaining = updatedBatches!.reduce(
              (s, b) => s + (b.looseUnitsRemaining ?? 0),
              0,
            );
          } else {
            if (looseDelta < 0 && packSize > 1) {
              const currentLoose = resolveCurrentSellableLoose(prod);
              if (qty <= currentLoose) {
                prod.sellableLooseUnitsRemaining = currentLoose - qty;
                prod.looseUnitsRemaining = prod.sellableLooseUnitsRemaining;
              } else {
                const needSealed = qty - currentLoose;
                const broken = Math.ceil(needSealed / packSize);
                const newLoose = broken * packSize - needSealed;
                prod.sellableStock = Math.max(0, resolveCurrentSellableStock(prod) - broken);
                prod.totalStock = Math.max(0, prod.totalStock - broken);
                prod.sellableLooseUnitsRemaining = newLoose;
                prod.looseUnitsRemaining = newLoose;
              }
            } else {
              const packsUsed = item.unitType === 'UNIT' ? qty : -packsDelta;
              prod.sellableStock = Math.max(0, resolveCurrentSellableStock(prod) - packsUsed);
              prod.totalStock = Math.max(0, prod.totalStock - packsUsed);
            }
          }
        }

        for (const [productId, prod] of touchedProducts.entries()) {
          await posDb.localProducts.update(productId, {
            totalStock: prod.totalStock,
            sellableStock: prod.sellableStock,
            looseUnitsRemaining: prod.looseUnitsRemaining,
            sellableLooseUnitsRemaining: prod.sellableLooseUnitsRemaining,
            batches: prod.batches,
          });
        }

        return recordId;
      },
    );

    // Generate synthetic sale response for receipt printing
    const productMap = new Map<string, { name: string; unit: string }>();
    for (const item of payload.items) {
      const prod = await posDb.localProducts.get(item.productId);
      if (prod) {
        productMap.set(item.productId, { name: prod.name, unit: prod.unit });
      }
    }

    const syntheticSale: SaleResponse = {
      id: `local-${id}`,
      receiptNumber: localReceiptNumber,
      subtotal: totals.subtotal,
      discountAmount: totals.totalDiscount,
      taxAmount: totals.taxTotal,
      totalAmount: totals.grandTotal,
      status: 'COMPLETED',
      paymentMethod: payload.paymentMethod,
      customerName: payload.customerName || null,
      doctorName: payload.doctorName || 'Self',
      customer: payload.customerName
        ? { id: 'local-cust', name: payload.customerName, phone: payload.customerPhone || null }
        : null,
      cashierName: 'Offline Mode (Local-First)',
      createdAt,
      itemsCount: payload.items.length,
      items: payload.items.map((item, idx) => {
        const prod = productMap.get(item.productId);
        const taxApplied = ((item.taxRatePercent || 0) * item.unitPrice * item.quantity) / 100;
        const discountAmount = item.discount || 0;
        return {
          id: `local-item-${idx}`,
          productId: item.productId,
          productName: prod?.name || item.productName || 'Medicine Item',
          unit: prod?.unit || item.unit || 'Unit',
          batchNumber: 'LOCAL-FEFO',
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discount: discountAmount,
          discountAmount,
          taxApplied,
          taxAmount: taxApplied,
          lineTotal: item.unitPrice * item.quantity - discountAmount,
        };
      }),
    };

    return { sale: syntheticSale, isOffline: true };
  },

  /**
   * 5. Opportunistic Background Sync with Conflict Detection
   */
  async syncPendingSales(): Promise<{
    successCount: number;
    conflictCount: number;
    errorCount: number;
  }> {
    const posDb = getPosDatabase();
    const pendingSales = await posDb.offlineSales.where('status').equals('pending_sync').toArray();

    if (pendingSales.length === 0) {
      return { successCount: 0, conflictCount: 0, errorCount: 0 };
    }

    let successCount = 0;
    let conflictCount = 0;
    let errorCount = 0;

    for (const record of pendingSales) {
      if (!record.id) continue;

      try {
        assertActivePosDatabase(posDb);
        const res = await salesApi.createSale(record.payload);
        if (res?.sale) {
          if (record.payload.prescriptionAssociation) {
            try {
              await prescriptionsApi.dispensePrescription(
                record.payload.prescriptionAssociation.prescriptionId,
                {
                  saleId: res.sale.id,
                  notes: record.payload.prescriptionAssociation.notes,
                  items: record.payload.prescriptionAssociation.items,
                },
              );
            } catch (rxSyncErr) {
              console.warn(
                `Failed to dispense linked prescription during offline sync for ${record.localReceiptNumber}:`,
                rxSyncErr,
              );
            }
          }
          await posDb.offlineSales.update(record.id, {
            status: 'synced',
            syncedAt: new Date().toISOString(),
            serverId: res.sale.id,
            errorReason: undefined,
          });
          successCount++;
        }
      } catch (err: any) {
        console.error(`Local sync error for ${record.localReceiptNumber}:`, err);
        const status = err?.response?.status;
        const rawMsg = err?.response?.data?.message || err?.message || 'Server sync error';
        const errMsg = Array.isArray(rawMsg) ? rawMsg.join(', ') : String(rawMsg);

        if (status === 400 || status === 409 || status === 422) {
          // Concurrent conflict: inventory was exhausted by another device while offline
          await posDb.offlineSales.update(record.id, {
            status: 'conflict',
            errorReason: errMsg,
            conflictDetails: {
              reason: errMsg,
              conflictingProduct: record.payload.items[0]?.productName || 'Medicine',
              requestedQty: record.payload.items[0]?.quantity || 1,
            },
          });
          conflictCount++;
        } else {
          errorCount++;
        }
      }
    }

    if (successCount > 0) {
      void this.autoPruneSyncedRecords();
    }

    return { successCount, conflictCount, errorCount };
  },

  /**
   * 6. Resolve Concurrent Conflict
   */
  async resolveConflict(
    recordId: number,
    resolution: 'OVERRIDE_ADJUST' | 'CANCEL',
  ): Promise<boolean> {
    const posDb = getPosDatabase();
    const record = await posDb.offlineSales.get(recordId);
    if (!record) return false;

    if (resolution === 'CANCEL') {
      await posDb.transaction(
        'rw',
        [posDb.offlineSales, posDb.localProducts],
        async () => {
          const nowMs = Date.now();
          const touchedProducts = new Map<string, LocalProductRecord>();

          if (record.deductionMode !== 'dual' && record.deductions) {
            // Legacy queue records stored pack-equivalent deductions per productId
            for (const [productId, packsDeducted] of Object.entries(record.deductions)) {
              if (!packsDeducted || packsDeducted <= 0) continue;
              const prod = await posDb.localProducts.get(productId);
              if (!prod) continue;
              const packSize = Math.max(1, Number((prod.attributes as Record<string, unknown>)?.packSize) || 1);
              const updatedBatches = adjustLocalBatchesDualFefo(
                prod.batches,
                packsDeducted,
                0,
                packSize,
              );
              const hasBatches = Array.isArray(updatedBatches) && updatedBatches.length > 0;
              await posDb.localProducts.update(productId, {
                totalStock: hasBatches
                  ? updatedBatches!.reduce((s, b) => s + b.quantityRemaining, 0)
                  : prod.totalStock + packsDeducted,
                sellableStock: hasBatches
                  ? updatedBatches!.reduce(
                      (s, b) => (new Date(b.expiryDate).getTime() > nowMs ? s + b.quantityRemaining : s),
                      0,
                    )
                  : resolveCurrentSellableStock(prod) + packsDeducted,
                batches: updatedBatches,
              });
            }
          } else {
            // Dual-counter records restore sealed packs & loose units per line in reverse order
            for (const item of [...record.payload.items].reverse()) {
              let prod = touchedProducts.get(item.productId);
              if (!prod) {
                prod = await posDb.localProducts.get(item.productId);
                if (!prod) continue;
                prod = {
                  ...prod,
                  batches: Array.isArray(prod.batches)
                    ? prod.batches.map((b) => ({
                        ...b,
                        looseUnitsRemaining: b.looseUnitsRemaining ?? 0,
                      }))
                    : prod.batches,
                };
                touchedProducts.set(item.productId, prod);
              }
              const packSize = Math.max(
                1,
                Number((prod.attributes as Record<string, unknown>)?.packSize) || 1,
              );
              const qty = Math.max(1, Math.ceil(item.quantity));
              const updatedBatches = adjustLocalBatchesDualFefo(
                prod.batches,
                item.unitType === 'UNIT' ? 0 : qty,
                item.unitType === 'UNIT' ? qty : 0,
                packSize,
              );
              const hasBatches = Array.isArray(updatedBatches) && updatedBatches.length > 0;
              if (hasBatches) {
                prod.batches = updatedBatches;
                prod.totalStock = updatedBatches!.reduce((s, b) => s + b.quantityRemaining, 0);
                prod.sellableStock = updatedBatches!.reduce(
                  (s, b) => (new Date(b.expiryDate).getTime() > nowMs ? s + b.quantityRemaining : s),
                  0,
                );
                prod.looseUnitsRemaining = updatedBatches!.reduce(
                  (s, b) => s + (b.looseUnitsRemaining ?? 0),
                  0,
                );
                prod.sellableLooseUnitsRemaining = updatedBatches!.reduce(
                  (s, b) =>
                    new Date(b.expiryDate).getTime() > nowMs
                      ? s + (b.looseUnitsRemaining ?? 0)
                      : s,
                  0,
                );
              } else if (item.unitType === 'UNIT' && packSize > 1) {
                const totalLoose = resolveCurrentSellableLoose(prod) + qty;
                const extraPacks = Math.floor(totalLoose / packSize);
                const remLoose = totalLoose % packSize;
                prod.totalStock += extraPacks;
                prod.sellableStock = resolveCurrentSellableStock(prod) + extraPacks;
                prod.looseUnitsRemaining = remLoose;
                prod.sellableLooseUnitsRemaining = remLoose;
              } else {
                prod.totalStock += qty;
                prod.sellableStock = resolveCurrentSellableStock(prod) + qty;
              }
            }

            for (const [productId, prod] of touchedProducts.entries()) {
              await posDb.localProducts.update(productId, {
                totalStock: prod.totalStock,
                sellableStock: prod.sellableStock,
                looseUnitsRemaining: prod.looseUnitsRemaining,
                sellableLooseUnitsRemaining: prod.sellableLooseUnitsRemaining,
                batches: prod.batches,
              });
            }
          }

          await posDb.offlineSales.delete(recordId);
        },
      );
      toast.info(`Conflicting sale #${record.localReceiptNumber} was cancelled.`);
      return true;
    }

    if (resolution === 'OVERRIDE_ADJUST') {
      // Force sync retry
      await posDb.offlineSales.update(recordId, { status: 'pending_sync' });
      assertActivePosDatabase(posDb);
      const res = await this.syncPendingSales();
      return res.successCount > 0;
    }

    return false;
  },

  /**
   * 7. Get live sync status summary
   */
  async getStatus(): Promise<LocalSyncStatus> {
    const posDb = getPosDatabase();
    const [meta, pendingCount, conflictCount, cachedCount] = await Promise.all([
      posDb.syncMetadata.get('catalog_sync'),
      posDb.offlineSales.where('status').equals('pending_sync').count(),
      posDb.offlineSales.where('status').equals('conflict').count(),
      posDb.localProducts.count(),
    ]);

    return {
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
      isSyncing: false,
      lastSyncedAt: meta?.lastSyncedAt || null,
      cachedProductsCount: cachedCount,
      pendingSalesCount: pendingCount,
      conflictSalesCount: conflictCount,
    };
  },

  /**
   * 8. Get all offline sale records ordered by creation date
   */
  async getAllOfflineSales(): Promise<OfflineSaleRecord[]> {
    const posDb = getPosDatabase();
    return await posDb.offlineSales.orderBy('createdAt').reverse().toArray();
  },

  /**
   * 9. Delete a single offline sale record
   */
  async deleteRecord(id: number): Promise<void> {
    const posDb = getPosDatabase();
    await posDb.offlineSales.delete(id);
  },

  /**
   * 10. Clear synced records from IndexedDB to maintain optimal performance
   */
  async clearSyncedRecords(): Promise<void> {
    const posDb = getPosDatabase();
    const syncedRecords = await posDb.offlineSales.where('status').equals('synced').toArray();
    const ids = syncedRecords.map((r) => r.id!).filter(Boolean);
    await posDb.offlineSales.bulkDelete(ids);
  },

  /**
   * 11. Rolling auto-prune for synced records older than 24 hours (caps at 50 max)
   */
  async autoPruneSyncedRecords(): Promise<void> {
    try {
      const posDb = getPosDatabase();
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const oldSynced = await posDb.offlineSales
        .where('status')
        .equals('synced')
        .and((r) => r.createdAt < oneDayAgo)
        .toArray();

      if (oldSynced.length > 0) {
        const ids = oldSynced.map((r) => r.id!).filter(Boolean);
        await posDb.offlineSales.bulkDelete(ids);
      }

      // Cap synced records at 50 max to keep IndexedDB lean
      const allSynced = await posDb.offlineSales
        .where('status')
        .equals('synced')
        .sortBy('createdAt');

      if (allSynced.length > 50) {
        const excessCount = allSynced.length - 50;
        const excessIds = allSynced.slice(0, excessCount).map((r) => r.id!).filter(Boolean);
        await posDb.offlineSales.bulkDelete(excessIds);
      }
    } catch (err) {
      console.warn('Auto-pruning synced offline sales skipped:', err);
    }
  },
};
