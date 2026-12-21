import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { Prisma, TransferStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RedisCacheService } from '../cache/redis-cache.service';
import { CreateStoreDto } from './dtos/create-store.dto';
import { UpdateStoreDto } from './dtos/update-store.dto';
import { BulkPricePushDto } from './dtos/bulk-price-push.dto';
import { BroadcastSettingDto } from './dtos/broadcast-setting.dto';
import {
  getPackSizeFromAttributes,
  getBatchEquivalentPacks,
  getBatchTotalUnits,
} from '../../common/utils/stock-units.util';

@Injectable()
export class StoresService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: RedisCacheService,
  ) {}

  async createStore(tenantId: string, dto: CreateStoreDto) {
    const store = await this.prisma.store.create({
      data: {
        tenantId,
        name: dto.name,
        address: dto.address,
        currency: dto.currency || 'PKR',
        taxRate: dto.taxRate ?? 0,
        receiptFooter: dto.receiptFooter,
        expiryAlertDays: dto.expiryAlertDays ?? 180,
      },
    });

    await this.invalidateStoreCaches(tenantId);

    return {
      success: true,
      data: store,
      message: 'Store created successfully',
    };
  }

  private async invalidateStoreCaches(tenantId: string) {
    await Promise.all([
      this.cache.invalidateTenantConfig(tenantId, 'stores'),
      this.cache.del(`chain:overview:${tenantId}`),
      this.cache.invalidateStoreInventory(tenantId),
      this.cache.invalidateTenantReports(tenantId),
    ]);
  }

  async findAllStores(tenantId: string, includeArchived = false) {
    const cacheKey = includeArchived
      ? `cfg:${tenantId}:stores:all-with-archived`
      : `cfg:${tenantId}:stores:all`;

    return this.cache.wrap(cacheKey, 900, async () => {
      if (!includeArchived) {
        const stores = await this.prisma.store.findMany({
          where: {
            tenantId,
            isActive: true,
          },
          orderBy: { createdAt: 'asc' },
        });

        return {
          success: true,
          data: stores,
          total: stores.length,
        };
      }

      const stores = await this.prisma.store.findMany({
        where: { tenantId },
        include: {
          _count: {
            select: {
              sales: true,
              batches: true,
              purchaseOrders: true,
              outgoingTransfers: true,
              incomingTransfers: true,
              prescriptions: true,
            },
          },
        },
        orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
      });

      const enriched = stores.map((store) => {
        const counts = store._count;
        const hasHistory =
          counts.sales > 0 ||
          counts.batches > 0 ||
          counts.purchaseOrders > 0 ||
          counts.outgoingTransfers > 0 ||
          counts.incomingTransfers > 0 ||
          counts.prescriptions > 0;

        return {
          ...store,
          canPermanentlyDelete: !hasHistory,
        };
      });

      return {
        success: true,
        data: enriched,
        total: enriched.length,
      };
    });
  }

  async findOneStore(tenantId: string, storeId: string) {
    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
    });

    if (!store || store.tenantId !== tenantId) {
      throw new NotFoundException(`Store with ID ${storeId} not found`);
    }

    return {
      success: true,
      data: store,
    };
  }

  async updateStore(tenantId: string, storeId: string, dto: UpdateStoreDto) {
    const dataToUpdate: Prisma.StoreUpdateInput = {};

    if (dto.name !== undefined) dataToUpdate.name = dto.name;
    if (dto.address !== undefined) dataToUpdate.address = dto.address;
    if (dto.currency !== undefined) dataToUpdate.currency = dto.currency;
    if (dto.taxRate !== undefined) dataToUpdate.taxRate = dto.taxRate;
    if (dto.receiptFooter !== undefined) dataToUpdate.receiptFooter = dto.receiptFooter;
    if (dto.expiryAlertDays !== undefined) dataToUpdate.expiryAlertDays = dto.expiryAlertDays;
    if (dto.isActive !== undefined) dataToUpdate.isActive = dto.isActive;

    const { existingStore, updatedStore } = await this.prisma.$transaction(async (tx) => {
      if (dto.isActive === false) {
        // Lock all tenant stores so concurrent archive requests cannot leave 0 active branches
        await tx.$queryRawUnsafe(
          `SELECT id FROM "Store" WHERE "tenantId" = $1 FOR UPDATE`,
          tenantId,
        );
      }

      const existing = await tx.store.findFirst({
        where: { id: storeId, tenantId },
      });

      if (!existing) {
        throw new NotFoundException(`Store with ID ${storeId} not found`);
      }

      if (dto.isActive === false && existing.isActive) {
        const activeCount = await tx.store.count({
          where: { tenantId, isActive: true },
        });
        if (activeCount <= 1) {
          throw new BadRequestException(
            'Cannot archive your only active pharmacy branch. Create or restore another branch first.',
          );
        }
      }

      const updated = await tx.store.update({
        where: { id: existing.id },
        data: dataToUpdate,
      });

      return { existingStore: existing, updatedStore: updated };
    });

    await this.invalidateStoreCaches(tenantId);

    return {
      success: true,
      data: updatedStore,
      message:
        dto.isActive === true && !existingStore.isActive
          ? 'Store branch restored successfully'
          : 'Store updated successfully',
    };
  }

  async softDeleteStore(tenantId: string, storeId: string) {
    const softDeleted = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe(
        `SELECT id FROM "Store" WHERE "tenantId" = $1 FOR UPDATE`,
        tenantId,
      );

      const store = await tx.store.findFirst({
        where: { id: storeId, tenantId },
      });

      if (!store) {
        throw new NotFoundException(`Store with ID ${storeId} not found`);
      }

      if (store.isActive) {
        const activeCount = await tx.store.count({
          where: { tenantId, isActive: true },
        });
        if (activeCount <= 1) {
          throw new BadRequestException(
            'Cannot archive your only active pharmacy branch. Create or restore another branch first.',
          );
        }
      }

      return tx.store.update({
        where: { id: store.id },
        data: { isActive: false },
      });
    });

    await this.invalidateStoreCaches(tenantId);

    return {
      success: true,
      data: softDeleted,
      message: 'Store branch archived successfully',
    };
  }

  async permanentDeleteStore(tenantId: string, storeId: string) {
    const deletedName = await this.prisma.$transaction(async (tx) => {
      // Locking tenant store rows FOR UPDATE blocks concurrent archives/restores AND any concurrent
      // FK child inserts (Batch, Sale, PurchaseOrder, StockTransfer, Prescription) referencing this store.
      await tx.$queryRawUnsafe(
        `SELECT id FROM "Store" WHERE "tenantId" = $1 FOR UPDATE`,
        tenantId,
      );

      const store = await tx.store.findFirst({
        where: { id: storeId, tenantId },
        include: {
          _count: {
            select: {
              sales: true,
              batches: true,
              purchaseOrders: true,
              outgoingTransfers: true,
              incomingTransfers: true,
              prescriptions: true,
            },
          },
        },
      });

      if (!store) {
        throw new NotFoundException(`Store with ID ${storeId} not found`);
      }

      if (store.isActive) {
        const activeCount = await tx.store.count({
          where: { tenantId, isActive: true },
        });
        if (activeCount <= 1) {
          throw new BadRequestException(
            'Cannot delete your only active pharmacy branch.',
          );
        }
      }

      const counts = store._count;
      const blockers: string[] = [];
      if (counts.sales > 0) blockers.push(`${counts.sales} sale(s)`);
      if (counts.batches > 0) blockers.push(`${counts.batches} stock batch(es)`);
      if (counts.purchaseOrders > 0) blockers.push(`${counts.purchaseOrders} purchase order(s)`);
      if (counts.outgoingTransfers + counts.incomingTransfers > 0) {
        blockers.push(`${counts.outgoingTransfers + counts.incomingTransfers} stock transfer(s)`);
      }
      if (counts.prescriptions > 0) blockers.push(`${counts.prescriptions} prescription(s)`);

      if (blockers.length > 0) {
        throw new BadRequestException(
          `Cannot permanently delete "${store.name}" because it has ${blockers.join(', ')}. Archive it instead to preserve historical records.`,
        );
      }

      const deleted = await tx.store.deleteMany({
        where: { id: store.id, tenantId },
      });

      if (deleted.count === 0) {
        throw new NotFoundException(`Store with ID ${storeId} not found`);
      }

      return store.name;
    });

    await this.invalidateStoreCaches(tenantId);

    return {
      success: true,
      message: `Branch "${deletedName}" permanently deleted`,
    };
  }

  /**
   * Enterprise Multi-Store Chain Overview
   * Consolidated KPIs, branch performance comparison, and transfer status.
   * Uses tenant-level aggregations and 60-second Redis caching to eliminate N*4 connection fan-out.
   */
  async getChainOverview(tenantId: string) {
    return this.cache.wrap(`chain:overview:${tenantId}`, 60, async () => {
      const stores = await this.prisma.store.findMany({
        where: { tenantId, isActive: true },
        orderBy: { createdAt: 'asc' },
      });

      if (stores.length === 0) {
        return {
          success: true,
          data: {
            totalStoresCount: 0,
            consolidated: {
              totalSalesToday: 0,
              totalSalesMonth: 0,
              totalInventoryCostValue: 0,
              totalRetailValue: 0,
              totalLowStockCount: 0,
              totalPendingTransfers: 0,
            },
            stores: [],
          },
        };
      }

      const storeIds = stores.map((s) => s.id);
      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

      // Execute 4 consolidated tenant-wide queries in parallel instead of 4 queries per store
      const [salesTodayByStore, salesMonthByStore, activeBatches, pendingTransfers] = await Promise.all([
        this.prisma.sale.groupBy({
          by: ['storeId'],
          where: {
            tenantId,
            storeId: { in: storeIds },
            status: 'COMPLETED',
            createdAt: { gte: startOfToday },
          },
          _count: { id: true },
          _sum: { totalAmount: true },
        }),
        this.prisma.sale.groupBy({
          by: ['storeId'],
          where: {
            tenantId,
            storeId: { in: storeIds },
            status: 'COMPLETED',
            createdAt: { gte: startOfMonth },
          },
          _count: { id: true },
          _sum: { totalAmount: true },
        }),
        this.prisma.batch.findMany({
          where: {
            tenantId,
            storeId: { in: storeIds },
            OR: [{ quantityRemaining: { gt: 0 } }, { looseUnitsRemaining: { gt: 0 } }],
          },
          select: {
            storeId: true,
            productId: true,
            quantityRemaining: true,
            looseUnitsRemaining: true,
            costPrice: true,
            sellPrice: true,
            product: {
              select: {
                lowStockThreshold: true,
                attributes: true,
              },
            },
          },
        }),
        this.prisma.stockTransfer.findMany({
          where: {
            tenantId,
            status: { in: [TransferStatus.REQUESTED, TransferStatus.DISPATCHED] },
            OR: [
              { sourceStoreId: { in: storeIds } },
              { targetStoreId: { in: storeIds } },
            ],
          },
          select: {
            sourceStoreId: true,
            targetStoreId: true,
          },
        }),
      ]);

      // Index sales aggregations by storeId
      const todaySalesMap = new Map(
        salesTodayByStore.map((r) => [r.storeId, { total: Number(r._sum.totalAmount || 0), count: r._count.id || 0 }]),
      );
      const monthSalesMap = new Map(
        salesMonthByStore.map((r) => [r.storeId, { total: Number(r._sum.totalAmount || 0), count: r._count.id || 0 }]),
      );

      // Group batches and compute inventory metrics per store
      interface StoreInventoryMetrics {
        count: number;
        units: number;
        cost: number;
        retail: number;
        lowStock: number;
        productStocks: Map<string, { equivPacks: number; threshold: number }>;
      }
      const inventoryByStore = new Map<string, StoreInventoryMetrics>();
      for (const batch of activeBatches) {
        let entry = inventoryByStore.get(batch.storeId);
        if (!entry) {
          entry = { count: 0, units: 0, cost: 0, retail: 0, lowStock: 0, productStocks: new Map() };
          inventoryByStore.set(batch.storeId, entry);
        }
        const packSize = getPackSizeFromAttributes(batch.product?.attributes);
        const equivPacks = getBatchEquivalentPacks(batch, packSize);
        const totalBatchUnits = getBatchTotalUnits(batch, packSize);
        entry.count++;
        entry.units += totalBatchUnits;
        entry.cost += Number(batch.costPrice) * equivPacks;
        entry.retail += Number(batch.sellPrice) * equivPacks;

        const existingProd = entry.productStocks.get(batch.productId) ?? {
          equivPacks: 0,
          threshold: batch.product?.lowStockThreshold ?? 10,
        };
        existingProd.equivPacks += equivPacks;
        entry.productStocks.set(batch.productId, existingProd);
      }

      for (const entry of inventoryByStore.values()) {
        let lowCount = 0;
        for (const prodAgg of entry.productStocks.values()) {
          if (prodAgg.equivPacks <= prodAgg.threshold) {
            lowCount++;
          }
        }
        entry.lowStock = lowCount;
      }

      // Group pending transfers by storeId
      const transferCountByStore = new Map<string, number>();
      for (const t of pendingTransfers) {
        transferCountByStore.set(t.sourceStoreId, (transferCountByStore.get(t.sourceStoreId) || 0) + 1);
        if (t.targetStoreId !== t.sourceStoreId) {
          transferCountByStore.set(t.targetStoreId, (transferCountByStore.get(t.targetStoreId) || 0) + 1);
        }
      }

      const storeSummaries = stores.map((store) => {
        const todaySales = todaySalesMap.get(store.id) || { total: 0, count: 0 };
        const monthSales = monthSalesMap.get(store.id) || { total: 0, count: 0 };
        const inv = inventoryByStore.get(store.id) || { count: 0, units: 0, cost: 0, retail: 0, lowStock: 0 };
        const pendingCount = transferCountByStore.get(store.id) || 0;

        return {
          id: store.id,
          name: store.name,
          address: store.address,
          currency: store.currency,
          taxRate: Number(store.taxRate),
          receiptFooter: store.receiptFooter,
          expiryAlertDays: store.expiryAlertDays || 180,
          salesToday: todaySales.total,
          salesCountToday: todaySales.count,
          salesMonth: monthSales.total,
          salesCountMonth: monthSales.count,
          activeBatchesCount: inv.count,
          totalUnitsInStock: inv.units,
          inventoryCostValue: Math.round(inv.cost * 100) / 100,
          retailValue: Math.round(inv.retail * 100) / 100,
          lowStockCount: inv.lowStock,
          pendingTransfers: pendingCount,
        };
      });

      // Consolidated totals across all stores
      const consolidated = storeSummaries.reduce(
        (acc, s) => {
          acc.totalSalesToday += s.salesToday;
          acc.totalSalesMonth += s.salesMonth;
          acc.totalInventoryCostValue += s.inventoryCostValue;
          acc.totalRetailValue += s.retailValue;
          acc.totalLowStockCount += s.lowStockCount;
          return acc;
        },
        {
          totalSalesToday: 0,
          totalSalesMonth: 0,
          totalInventoryCostValue: 0,
          totalRetailValue: 0,
          totalLowStockCount: 0,
          totalPendingTransfers: pendingTransfers.length,
        },
      );

      return {
        success: true,
        data: {
          totalStoresCount: stores.length,
          consolidated: {
            totalSalesToday: Math.round(consolidated.totalSalesToday * 100) / 100,
            totalSalesMonth: Math.round(consolidated.totalSalesMonth * 100) / 100,
            totalInventoryCostValue: Math.round(consolidated.totalInventoryCostValue * 100) / 100,
            totalRetailValue: Math.round(consolidated.totalRetailValue * 100) / 100,
            totalLowStockCount: consolidated.totalLowStockCount,
            totalPendingTransfers: consolidated.totalPendingTransfers,
          },
          stores: storeSummaries,
        },
      };
    });
  }

  /**
   * Enterprise Bulk Price Push across stores
   * Pushes fixed selling price or percentage adjustment across target branches
   */
  async bulkPricePush(tenantId: string, dto: import('./dtos/bulk-price-push.dto').BulkPricePushDto) {
    // 1. Determine target stores
    let targetStores = await this.prisma.store.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, name: true },
    });

    if (dto.targetStoreIds && dto.targetStoreIds.length > 0) {
      targetStores = targetStores.filter((s) => dto.targetStoreIds!.includes(s.id));
    }

    if (targetStores.length === 0) {
      throw new BadRequestException('No valid active stores found for price push');
    }

    const storeIds = targetStores.map((s) => s.id);

    // 2. Build batch filter (only active non-depleted stock batches)
    const batchWhere: Prisma.BatchWhereInput = {
      tenantId,
      storeId: { in: storeIds },
      OR: [{ quantityRemaining: { gt: 0 } }, { looseUnitsRemaining: { gt: 0 } }],
    };

    if (dto.productId) {
      batchWhere.productId = dto.productId;
    }

    if (dto.category) {
      batchWhere.product = { category: dto.category };
    }

    let updatedBatchesCount = 0;

    // 3. Apply updates
    if (dto.newSellPrice !== undefined) {
      const result = await this.prisma.batch.updateMany({
        where: batchWhere,
        data: { sellPrice: dto.newSellPrice },
      });
      updatedBatchesCount = result.count;
    } else if (dto.percentageAdjustment !== undefined) {
      const multiplier = 1 + dto.percentageAdjustment / 100;
      updatedBatchesCount = await this.prisma.$transaction(async (tx) => {
        const batches = await tx.batch.findMany({
          where: batchWhere,
          select: { id: true, sellPrice: true },
        });
        if (batches.length === 0) return 0;

        let count = 0;
        for (const b of batches) {
          const newPrice = Math.max(0, Math.round(Number(b.sellPrice) * multiplier * 100) / 100);
          const res = await tx.batch.updateMany({
            where: {
              id: b.id,
              tenantId,
              storeId: { in: storeIds },
              sellPrice: b.sellPrice,
              OR: [{ quantityRemaining: { gt: 0 } }, { looseUnitsRemaining: { gt: 0 } }],
            },
            data: { sellPrice: newPrice },
          });
          if (res.count === 0) {
            throw new BadRequestException(
              'A batch price or stock state changed concurrently during percentage price push. Please retry.',
            );
          }
          count += res.count;
        }
        return count;
      });
    } else {
      throw new BadRequestException('Must provide either newSellPrice or percentageAdjustment');
    }

    // Invalidate inventory and chain overview caches for affected stores
    await Promise.all([
      ...storeIds.map((sId) => this.cache.invalidateStoreInventory(tenantId, sId)),
      this.cache.del(`chain:overview:${tenantId}`),
    ]);

    return {
      success: true,
      data: {
        updatedBatchesCount,
        affectedStoresCount: storeIds.length,
        storeNames: targetStores.map((s) => s.name),
        reason: dto.reason || 'Central enterprise price update',
      },
      message: `Successfully pushed price update to ${updatedBatchesCount} batches across ${storeIds.length} store branch(es).`,
    };
  }

  /**
   * Enterprise Broadcast Settings across stores
   * Pushes tax rates, receipt footers, and expiry alerts across target branches
   */
  async broadcastSetting(tenantId: string, dto: import('./dtos/broadcast-setting.dto').BroadcastSettingDto) {
    let targetStores = await this.prisma.store.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, name: true },
    });

    if (dto.targetStoreIds && dto.targetStoreIds.length > 0) {
      targetStores = targetStores.filter((s) => dto.targetStoreIds!.includes(s.id));
    }

    if (targetStores.length === 0) {
      throw new BadRequestException('No active store branches selected');
    }

    const storeIds = targetStores.map((s) => s.id);
    const updateData: Prisma.StoreUpdateInput = {};

    if (dto.taxRate !== undefined) updateData.taxRate = dto.taxRate;
    if (dto.receiptFooter !== undefined) updateData.receiptFooter = dto.receiptFooter;
    if (dto.expiryAlertDays !== undefined) updateData.expiryAlertDays = dto.expiryAlertDays;

    if (Object.keys(updateData).length === 0) {
      throw new BadRequestException('No settings provided to broadcast');
    }

    const result = await this.prisma.store.updateMany({
      where: {
        tenantId,
        id: { in: storeIds },
      },
      data: updateData,
    });

    await Promise.all([
      this.cache.invalidateTenantConfig(tenantId, 'stores'),
      this.cache.del(`chain:overview:${tenantId}`),
    ]);

    return {
      success: true,
      data: {
        updatedStoresCount: result.count,
        storeNames: targetStores.map((s) => s.name),
      },
      message: `Broadcasted settings to ${result.count} store branch(es) successfully.`,
    };
  }
}

