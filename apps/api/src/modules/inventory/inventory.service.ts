import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisCacheService } from '../cache/redis-cache.service';
import { ReceiveStockDto } from './dtos/receive-stock.dto';
import { UpdateBatchDto } from './dtos/update-batch.dto';
import { AdjustStockDto } from './dtos/adjust-stock.dto';
import { ProductsService } from '../products/products.service';
import { Prisma } from '@prisma/client';
import {
  getPackSizeFromAttributes,
  getBatchTotalUnits,
  getBatchEquivalentPacks,
  computeLooseDeduction,
} from '../../common/utils/stock-units.util';

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: RedisCacheService,
    private readonly productsService: ProductsService,
  ) {}

  /**
   * Receive a new stock shipment batch for an existing product
   */
  async receiveStock(tenantId: string, dto: ReceiveStockDto) {
    // 1. Verify Product exists for Tenant
    const product = await this.prisma.product.findFirst({
      where: { id: dto.productId, tenantId },
    });

    if (!product) {
      throw new NotFoundException(`Product with ID "${dto.productId}" not found`);
    }

    // 2. Locate target Store for Tenant
    let store: { id: string; name: string } | null = null;
    if (dto.storeId) {
      store = await this.prisma.store.findFirst({
        where: { id: dto.storeId, tenantId, isActive: true },
      });
      if (!store) {
        throw new NotFoundException(`Active store with ID "${dto.storeId}" not found for this tenant`);
      }
    } else {
      store = await this.prisma.store.findFirst({
        where: { tenantId, isActive: true },
        orderBy: { createdAt: 'asc' },
      });
      if (!store) {
        store = await this.prisma.store.create({
          data: {
            tenantId,
            name: 'Main Pharmacy Store',
          },
        });
      }
    }

    // 3. Format/generate batch number
    const generatedBatchNumber =
      dto.batchNumber?.trim() ||
      `BN-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`;

    const expiryDate = new Date(dto.expiryDate);
    if (isNaN(expiryDate.getTime())) {
      throw new BadRequestException('Invalid expiry date format');
    }

    // 4. Create Batch & optionally update product metadata inside transaction
    const { createdBatch: newBatch, totalStock } = await this.prisma.$transaction(async (tx) => {
      // Create batch record
      const createdBatch = await tx.batch.create({
        data: {
          tenantId,
          storeId: store.id,
          productId: product.id,
          batchNumber: generatedBatchNumber,
          expiryDate,
          costPrice: new Prisma.Decimal(dto.costPrice),
          sellPrice: new Prisma.Decimal(dto.sellPrice),
          quantityReceived: dto.quantity,
          quantityRemaining: dto.quantity,
        },
      });

      // Optionally update product metadata only if rack/vendor info provided
      const metadataUpdates = {
        ...(dto.rackNumber?.trim() ? { rackNumber: dto.rackNumber.trim() } : {}),
        ...(dto.vendorName?.trim() ? { vendorName: dto.vendorName.trim() } : {}),
        ...(dto.mfgDate?.trim() ? { mfgDate: dto.mfgDate.trim() } : {}),
        ...(dto.purchaseInvoiceNumber?.trim()
          ? { purchaseInvoiceNumber: dto.purchaseInvoiceNumber.trim() }
          : {}),
        ...(dto.purchaseInvoiceDate?.trim()
          ? { purchaseInvoiceDate: dto.purchaseInvoiceDate.trim() }
          : {}),
      };

      if (Object.keys(metadataUpdates).length > 0) {
        await tx.$queryRawUnsafe(
          `SELECT id FROM "Product" WHERE id = $1 AND "tenantId" = $2 FOR NO KEY UPDATE`,
          product.id,
          tenantId,
        );
        const freshProduct = await tx.product.findFirst({
          where: { id: product.id, tenantId },
          select: { attributes: true },
        });
        const existingAttrs = (freshProduct?.attributes as Record<string, unknown>) || {};
        await tx.product.updateMany({
          where: { id: product.id, tenantId },
          data: {
            attributes: { ...existingAttrs, ...metadataUpdates } as Prisma.InputJsonValue,
          },
        });
      }

      const txBatches = await tx.batch.findMany({
        where: {
          tenantId,
          productId: product.id,
          OR: [{ quantityRemaining: { gt: 0 } }, { looseUnitsRemaining: { gt: 0 } }],
        },
        select: { quantityRemaining: true },
      });
      const txTotalStock = txBatches.reduce((sum, b) => sum + b.quantityRemaining, 0);

      return { createdBatch, totalStock: txTotalStock };
    });

    await this.cache.invalidateStoreInventory(tenantId, store?.id);

    return {
      success: true,
      message: `Received ${dto.quantity} units for "${product.name}" under Batch ${newBatch.batchNumber}`,
      batch: {
        id: newBatch.id,
        batchNumber: newBatch.batchNumber,
        quantityReceived: newBatch.quantityReceived,
        quantityRemaining: newBatch.quantityRemaining,
        costPrice: Number(newBatch.costPrice),
        sellPrice: Number(newBatch.sellPrice),
        expiryDate: newBatch.expiryDate.toISOString(),
      },
      product: {
        id: product.id,
        name: product.name,
        totalStock,
      },
    };
  }

  /**
   * Get FEFO-ordered active batches for a product
   */
  async getProductBatches(tenantId: string, productId: string, storeId?: string) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, tenantId },
    });

    if (!product) {
      throw new NotFoundException(`Product with ID "${productId}" not found`);
    }

    const effectiveStoreId = storeId && storeId !== 'all' ? storeId : undefined;
    if (effectiveStoreId) {
      const store = await this.prisma.store.findFirst({
        where: { id: effectiveStoreId, tenantId, isActive: true },
      });
      if (!store) {
        throw new NotFoundException(`Active store with ID "${effectiveStoreId}" not found for this tenant`);
      }
    }

    const batches = await this.prisma.batch.findMany({
      where: {
        productId,
        tenantId,
        ...(effectiveStoreId ? { storeId: effectiveStoreId } : {}),
      },
      orderBy: { expiryDate: 'asc' },
    });

    const now = new Date();
    const productAttrs = (product.attributes as Record<string, unknown>) || {};
    const packSize = getPackSizeFromAttributes(productAttrs);

    const formattedBatches = batches.map((batch) => {
      const expiry = new Date(batch.expiryDate);
      const diffMs = expiry.getTime() - now.getTime();
      const daysUntilExpiry = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

      return {
        id: batch.id,
        batchNumber: batch.batchNumber,
        expiryDate: batch.expiryDate.toISOString(),
        costPrice: Number(batch.costPrice),
        sellPrice: Number(batch.sellPrice),
        quantityReceived: batch.quantityReceived,
        quantityRemaining: batch.quantityRemaining,
        looseUnitsRemaining: batch.looseUnitsRemaining ?? 0,
        daysUntilExpiry,
        isExpired: daysUntilExpiry <= 0,
        isNearExpiry: daysUntilExpiry > 0 && daysUntilExpiry <= 180,
        createdAt: batch.createdAt.toISOString(),
        vendorName: (productAttrs.vendorName as string) || null,
        mfgDate: (productAttrs.mfgDate as string) || null,
        purchaseInvoiceNumber: (productAttrs.purchaseInvoiceNumber as string) || null,
        purchaseInvoiceDate: (productAttrs.purchaseInvoiceDate as string) || null,
        rackNumber: (productAttrs.rackNumber as string) || null,
      };
    });

    const totalStock = formattedBatches.reduce((sum, b) => sum + b.quantityRemaining, 0);
    const totalLooseRemainder = formattedBatches.reduce((sum, b) => sum + b.looseUnitsRemaining, 0);
    const totalLooseUnits = totalStock * packSize + totalLooseRemainder;

    return {
      product: {
        id: product.id,
        name: product.name,
        category: product.category,
        unit: product.unit,
        packSize,
        totalStock,
        looseUnitsRemaining: totalLooseRemainder,
        totalLooseUnits,
      },
      batches: formattedBatches,
    };
  }

  /**
   * Update specific batch details (Batch #, Expiry Date, Price, Quantities, Vendor, Invoice, Rack)
   */
  async updateBatch(
    tenantId: string,
    userId: string | undefined,
    batchId: string,
    dto: UpdateBatchDto,
  ) {
    let parsedExpiryDate: Date | undefined;
    if (dto.expiryDate) {
      const parsedDate = new Date(dto.expiryDate);
      if (isNaN(parsedDate.getTime())) {
        throw new BadRequestException('Invalid expiry date format');
      }
      parsedExpiryDate = parsedDate;
    }

    const normalizeMetaValue = (value?: string | null): string | null =>
      typeof value === 'string' ? value.trim() || null : null;

    const { existingBatch, updatedBatch, finalAttrs } = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe(
        `SELECT id FROM "Batch" WHERE id = $1 AND "tenantId" = $2 FOR UPDATE`,
        batchId,
        tenantId,
      );

      const batchRecord = await tx.batch.findFirst({
        where: { id: batchId, tenantId },
        include: { product: true },
      });

      if (!batchRecord) {
        throw new NotFoundException(`Stock batch with ID "${batchId}" not found`);
      }

      const updateCount = await tx.batch.updateMany({
        where: { id: batchId, tenantId },
        data: {
          ...(dto.batchNumber ? { batchNumber: dto.batchNumber.trim() } : {}),
          ...(parsedExpiryDate ? { expiryDate: parsedExpiryDate } : {}),
          ...(dto.costPrice !== undefined ? { costPrice: new Prisma.Decimal(dto.costPrice) } : {}),
          ...(dto.sellPrice !== undefined ? { sellPrice: new Prisma.Decimal(dto.sellPrice) } : {}),
          ...(dto.quantityRemaining !== undefined
            ? { quantityRemaining: dto.quantityRemaining }
            : {}),
          ...(dto.quantityReceived !== undefined
            ? { quantityReceived: dto.quantityReceived }
            : {}),
        },
      });

      if (updateCount.count === 0) {
        throw new NotFoundException(`Stock batch with ID "${batchId}" not found`);
      }

      const updated = await tx.batch.findFirstOrThrow({
        where: { id: batchId, tenantId },
      });

      if (
        dto.quantityRemaining !== undefined &&
        dto.quantityRemaining !== batchRecord.quantityRemaining
      ) {
        const difference = dto.quantityRemaining - batchRecord.quantityRemaining;
        await (tx as any).auditLog.create({
          data: {
            tenantId,
            userId: userId || null,
            action: 'MANUAL_STOCK_ADJUSTMENT',
            entityType: 'Batch',
            entityId: batchId,
            metadata: {
              batchNumber: updated.batchNumber,
              productId: batchRecord.productId,
              productName: batchRecord.product?.name ?? 'Unknown',
              oldQuantity: batchRecord.quantityRemaining,
              newQuantity: dto.quantityRemaining,
              difference,
              reason: 'BATCH_EDIT',
              notes: 'Adjusted via batch edit modal',
            },
          },
        });
      }

      // Update product attributes if procurement / location fields provided
      const metadataUpdates = {
        ...(dto.vendorName !== undefined ? { vendorName: normalizeMetaValue(dto.vendorName) } : {}),
        ...(dto.mfgDate !== undefined ? { mfgDate: normalizeMetaValue(dto.mfgDate) } : {}),
        ...(dto.purchaseInvoiceNumber !== undefined
          ? { purchaseInvoiceNumber: normalizeMetaValue(dto.purchaseInvoiceNumber) }
          : {}),
        ...(dto.purchaseInvoiceDate !== undefined
          ? { purchaseInvoiceDate: normalizeMetaValue(dto.purchaseInvoiceDate) }
          : {}),
        ...(dto.rackNumber !== undefined ? { rackNumber: normalizeMetaValue(dto.rackNumber) } : {}),
      };

      const baseAttrs = (batchRecord.product.attributes as Record<string, unknown>) || {};
      let mergedAttrs: Record<string, unknown> = { ...baseAttrs };

      if (Object.keys(metadataUpdates).length > 0) {
        await tx.$queryRawUnsafe(
          `SELECT id FROM "Product" WHERE id = $1 AND "tenantId" = $2 FOR UPDATE`,
          batchRecord.productId,
          tenantId,
        );
        const freshProduct = await tx.product.findFirst({
          where: { id: batchRecord.productId, tenantId },
          select: { attributes: true },
        });
        const existingAttrs = (freshProduct?.attributes as Record<string, unknown>) || {};
        mergedAttrs = { ...existingAttrs, ...metadataUpdates };
        await tx.product.updateMany({
          where: { id: batchRecord.productId, tenantId },
          data: {
            attributes: mergedAttrs as Prisma.InputJsonValue,
          },
        });
      }

      return { existingBatch: batchRecord, updatedBatch: updated, finalAttrs: mergedAttrs };
    });

    await this.cache.invalidateStoreInventory(tenantId, existingBatch.storeId);

    return {
      success: true,
      message: `Batch ${updatedBatch.batchNumber} updated successfully`,
      batch: {
        id: updatedBatch.id,
        batchNumber: updatedBatch.batchNumber,
        expiryDate: updatedBatch.expiryDate.toISOString(),
        costPrice: Number(updatedBatch.costPrice),
        sellPrice: Number(updatedBatch.sellPrice),
        quantityReceived: updatedBatch.quantityReceived,
        quantityRemaining: updatedBatch.quantityRemaining,
        looseUnitsRemaining: updatedBatch.looseUnitsRemaining ?? 0,
        vendorName: (finalAttrs.vendorName as string) || null,
        mfgDate: (finalAttrs.mfgDate as string) || null,
        purchaseInvoiceNumber: (finalAttrs.purchaseInvoiceNumber as string) || null,
        purchaseInvoiceDate: (finalAttrs.purchaseInvoiceDate as string) || null,
        rackNumber: (finalAttrs.rackNumber as string) || null,
      },
    };
  }

  /**
   * FEFO Stock Selection Logic: Select batches to deduct from for a sale
   * Always prefers earliest expiring active non-expired stock first.
   * Throws BadRequestException if available stock is insufficient.
   */
  async selectBatchesForSale(
    tenantId: string,
    productId: string,
    quantityNeeded: number,
    storeId?: string,
    allowExpired: boolean = false,
    tx?: Prisma.TransactionClient,
    knownProduct?: { id: string; name: string; unit: string; attributes?: unknown },
    preloadedBatches?: Array<{
      id: string;
      productId: string;
      batchNumber: string;
      expiryDate: Date;
      costPrice: any;
      sellPrice: any;
      quantityRemaining: number;
      looseUnitsRemaining?: number | null;
    }>,
    unitMode: 'PACK' | 'UNIT' = 'PACK',
    packSizeOverride?: number,
  ) {
    if (!quantityNeeded || quantityNeeded <= 0) {
      throw new BadRequestException('Requested quantity must be greater than zero');
    }

    const db = tx || this.prisma;

    const product =
      knownProduct ||
      (await db.product.findFirst({
        where: { id: productId, tenantId },
      }));

    if (!product) {
      throw new NotFoundException(`Product with ID "${productId}" not found`);
    }

    let targetStoreId = storeId && storeId !== 'all' ? storeId : undefined;
    if (targetStoreId) {
      if (!knownProduct) {
        const store = await db.store.findFirst({
          where: { id: targetStoreId, tenantId, isActive: true },
        });
        if (!store) {
          throw new NotFoundException(`Active store with ID "${targetStoreId}" not found for this tenant`);
        }
      }
    } else {
      const primaryStore = await db.store.findFirst({
        where: { tenantId, isActive: true },
        orderBy: { createdAt: 'asc' },
      });
      if (!primaryStore) {
        throw new NotFoundException('No active store found for this tenant to allocate batches from');
      }
      targetStoreId = primaryStore.id;
    }

    const now = new Date();
    const isUnitMode = unitMode === 'UNIT';
    const resolvedPackSize =
      packSizeOverride && packSizeOverride > 0
        ? packSizeOverride
        : getPackSizeFromAttributes(product.attributes);

    // Query active batches with stock remaining > 0 (or looseUnitsRemaining > 0 for loose mode), ordered by expiry date ASC (FEFO)
    const batches = preloadedBatches
      ? preloadedBatches.filter(
          (b) =>
            b.productId === productId &&
            (isUnitMode
              ? b.quantityRemaining > 0 || (b.looseUnitsRemaining ?? 0) > 0
              : b.quantityRemaining > 0) &&
            (allowExpired || new Date(b.expiryDate) > now),
        )
      : await db.batch.findMany({
          where: {
            tenantId,
            productId,
            storeId: targetStoreId,
            ...(isUnitMode
              ? { OR: [{ quantityRemaining: { gt: 0 } }, { looseUnitsRemaining: { gt: 0 } }] }
              : { quantityRemaining: { gt: 0 } }),
            ...(!allowExpired ? { expiryDate: { gt: now } } : {}),
          },
          orderBy: { expiryDate: 'asc' },
        });

    if (isUnitMode) {
      const totalAvailableUnits = batches.reduce(
        (sum, b) => sum + getBatchTotalUnits(b, resolvedPackSize),
        0,
      );

      if (totalAvailableUnits < quantityNeeded) {
        throw new BadRequestException(
          `Insufficient available loose units for medicine "${product.name}". Requested: ${quantityNeeded} unit(s), Available non-expired units: ${totalAvailableUnits}.`,
        );
      }

      let remainingUnitsToDeduct = quantityNeeded;
      const allocations: Array<{
        batchId: string;
        batchNumber: string;
        expiryDate: Date;
        costPrice: number;
        sellPrice: number;
        quantityToDeduct: number;
        looseUnitsDeducted: number;
        looseUnitsRemainingBefore: number;
        looseUnitsRemainingAfter: number;
        unitsAllocated: number;
        quantityRemainingBefore: number;
        quantityRemainingAfter: number;
      }> = [];

      for (const batch of batches) {
        if (remainingUnitsToDeduct <= 0) break;

        const batchTotalUnits = getBatchTotalUnits(batch, resolvedPackSize);
        if (batchTotalUnits <= 0) continue;

        const takeUnits = Math.min(batchTotalUnits, remainingUnitsToDeduct);
        const deduction = computeLooseDeduction(
          batch.quantityRemaining,
          batch.looseUnitsRemaining ?? 0,
          takeUnits,
          resolvedPackSize,
        );

        allocations.push({
          batchId: batch.id,
          batchNumber: batch.batchNumber,
          expiryDate: batch.expiryDate,
          costPrice: Number(batch.costPrice),
          sellPrice: Number(batch.sellPrice),
          quantityToDeduct: deduction.packsToDeduct,
          looseUnitsDeducted: takeUnits,
          looseUnitsRemainingBefore: deduction.looseBefore,
          looseUnitsRemainingAfter: deduction.looseAfter,
          unitsAllocated: takeUnits,
          quantityRemainingBefore: batch.quantityRemaining,
          quantityRemainingAfter: deduction.packsAfter,
        });

        // Update in-memory pool so subsequent cart lines see updated sealed + loose counts
        batch.quantityRemaining = deduction.packsAfter;
        batch.looseUnitsRemaining = deduction.looseAfter;
        remainingUnitsToDeduct -= takeUnits;
      }

      return {
        productId: product.id,
        productName: product.name,
        unit: product.unit,
        totalQuantityRequested: quantityNeeded,
        totalQuantityAllocated: quantityNeeded - remainingUnitsToDeduct,
        allocations,
      };
    }

    const totalAvailable = batches.reduce((sum, b) => sum + b.quantityRemaining, 0);

    if (totalAvailable < quantityNeeded) {
      throw new BadRequestException(
        `Insufficient available stock for medicine "${product.name}". Requested: ${quantityNeeded} ${product.unit}(s), Available non-expired stock: ${totalAvailable} ${product.unit}(s).`,
      );
    }

    let remainingToDeduct = quantityNeeded;
    const allocations: Array<{
      batchId: string;
      batchNumber: string;
      expiryDate: Date;
      costPrice: number;
      sellPrice: number;
      quantityToDeduct: number;
      looseUnitsDeducted: number;
      looseUnitsRemainingBefore: number;
      looseUnitsRemainingAfter: number;
      unitsAllocated: number;
      quantityRemainingBefore: number;
      quantityRemainingAfter: number;
    }> = [];

    for (const batch of batches) {
      if (remainingToDeduct <= 0) break;

      const deductAmount = Math.min(batch.quantityRemaining, remainingToDeduct);
      const remainingAfter = batch.quantityRemaining - deductAmount;
      const currentLoose = batch.looseUnitsRemaining ?? 0;

      allocations.push({
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        expiryDate: batch.expiryDate,
        costPrice: Number(batch.costPrice),
        sellPrice: Number(batch.sellPrice),
        quantityToDeduct: deductAmount,
        looseUnitsDeducted: 0,
        looseUnitsRemainingBefore: currentLoose,
        looseUnitsRemainingAfter: currentLoose,
        unitsAllocated: deductAmount,
        quantityRemainingBefore: batch.quantityRemaining,
        quantityRemainingAfter: remainingAfter,
      });

      // Update in-memory pool so subsequent allocations on same product know the new remaining count
      batch.quantityRemaining = remainingAfter;
      remainingToDeduct -= deductAmount;
    }

    return {
      productId: product.id,
      productName: product.name,
      unit: product.unit,
      totalQuantityRequested: quantityNeeded,
      totalQuantityAllocated: quantityNeeded - remainingToDeduct,
      allocations,
    };
  }

  /**
   * Step 1.11 — Manual Stock Adjustment
   * Lets staff correct batch stock counts (damage, loss, recount, expired writeoff)
   * Creates an immutable AuditLog entry recording who made the change, when, and why.
   */
  async adjustBatchStock(
    tenantId: string,
    userId: string | undefined,
    batchId: string,
    dto: AdjustStockDto,
  ) {
    const newQuantity = dto.newQuantity;

    const txOutcome = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe(
        `SELECT id FROM "Batch" WHERE id = $1 AND "tenantId" = $2 FOR UPDATE`,
        batchId,
        tenantId,
      );

      const existingBatch = await tx.batch.findFirst({
        where: { id: batchId, tenantId },
        include: { product: true },
      });

      if (!existingBatch) {
        throw new NotFoundException(`Stock batch with ID "${batchId}" not found`);
      }

      const oldQuantity = existingBatch.quantityRemaining;
      const oldLooseQuantity = existingBatch.looseUnitsRemaining ?? 0;
      const newLooseQuantity = newQuantity === 0 ? 0 : oldLooseQuantity;
      const difference = newQuantity - oldQuantity;
      const looseDifference = newLooseQuantity - oldLooseQuantity;
      const clearsLooseRemainder = newQuantity === 0 && oldLooseQuantity > 0;

      if (difference === 0 && !clearsLooseRemainder) {
        return {
          unchanged: true as const,
          existingBatch,
          oldQuantity,
          difference,
          oldLooseQuantity,
          newLooseQuantity,
          looseDifference,
        };
      }

      if (dto.reason === 'EXPIRED_WRITEOFF' && newQuantity >= oldQuantity && !clearsLooseRemainder) {
        throw new BadRequestException(
          'Expired stock write-off must reduce remaining batch quantity.',
        );
      }

      // 1. Update batch quantity atomically with tenant scoping (and expiry check for write-offs)
      const now = new Date();
      const conditionalUpdate = await tx.batch.updateMany({
        where: {
          id: batchId,
          tenantId,
          ...(dto.reason === 'EXPIRED_WRITEOFF' ? { expiryDate: { lte: now } } : {}),
        },
        data: {
          quantityRemaining: newQuantity,
          ...(newQuantity === 0 ? { looseUnitsRemaining: 0 } : {}),
        },
      });

      if (conditionalUpdate.count === 0) {
        if (dto.reason === 'EXPIRED_WRITEOFF') {
          throw new ConflictException(
            `Batch #${existingBatch.batchNumber} is no longer expired and cannot be written off as expired stock. Please refresh.`,
          );
        }
        throw new NotFoundException(`Stock batch with ID "${batchId}" not found`);
      }

      const updatedBatch = await tx.batch.findFirstOrThrow({
        where: { id: batchId, tenantId },
      });

      // 2. Create AuditLog paper trail entry
      const auditLog = await (tx as any).auditLog.create({
        data: {
          tenantId,
          userId: userId || null,
          action: 'MANUAL_STOCK_ADJUSTMENT',
          entityType: 'Batch',
          entityId: batchId,
          metadata: {
            batchNumber: existingBatch.batchNumber,
            productId: existingBatch.productId,
            productName: existingBatch.product.name,
            unit: existingBatch.product.unit,
            oldQuantity,
            newQuantity,
            difference,
            ...(looseDifference !== 0
              ? {
                  oldLooseQuantity,
                  newLooseQuantity,
                  looseDifference,
                }
              : {}),
            reason: dto.reason,
            notes: dto.notes?.trim() || null,
            adjustedAt: new Date().toISOString(),
          },
        },
      });

      return {
        unchanged: false as const,
        existingBatch,
        oldQuantity,
        difference,
        oldLooseQuantity,
        newLooseQuantity,
        looseDifference,
        updatedBatch,
        auditLog,
      };
    });

    if (txOutcome.unchanged) {
      return {
        success: true,
        message: 'No stock adjustment needed (quantity unchanged)',
        batch: {
          id: txOutcome.existingBatch.id,
          batchNumber: txOutcome.existingBatch.batchNumber,
          quantityRemaining: txOutcome.existingBatch.quantityRemaining,
          looseUnitsRemaining: txOutcome.existingBatch.looseUnitsRemaining ?? 0,
        },
      };
    }

    const { existingBatch, oldQuantity, difference, oldLooseQuantity, newLooseQuantity, looseDifference, ...result } = txOutcome;

    await this.cache.invalidateStoreInventory(tenantId, existingBatch.storeId);

    const messageText =
      difference === 0 && looseDifference !== 0
        ? `Batch ${result.updatedBatch.batchNumber} loose remainder cleared from ${oldLooseQuantity} to ${newLooseQuantity} (${looseDifference} loose units). Reason: ${dto.reason}`
        : `Batch ${result.updatedBatch.batchNumber} stock adjusted from ${oldQuantity} to ${newQuantity} (${difference > 0 ? '+' : ''}${difference} units)${
            looseDifference !== 0 ? ` and ${oldLooseQuantity} to ${newLooseQuantity} loose units` : ''
          }. Reason: ${dto.reason}`;

    return {
      success: true,
      message: messageText,
      batch: {
        id: result.updatedBatch.id,
        batchNumber: result.updatedBatch.batchNumber,
        oldQuantity,
        newQuantity: result.updatedBatch.quantityRemaining,
        difference,
        ...(looseDifference !== 0
          ? {
              oldLooseQuantity,
              newLooseQuantity,
              looseDifference,
            }
          : {}),
      },
      auditLogId: result.auditLog.id,
    };
  }

  /**
   * Step 1.10 — Inventory Aggregation & Exception Dashboard Data
   * Computes real-time stock levels per store/product across batches.
   * Supports filtering for lowStockOnly and expiringSoonOnly exceptions.
   */
  async getInventoryAggregation(
    tenantId: string,
    query: {
      storeId?: string;
      inStockOnly?: boolean;
      lowStockOnly?: boolean;
      expiringSoonOnly?: boolean;
      priorityOnly?: boolean;
      unstockedOnly?: boolean;
      expiryAlertDays?: number;
      lowStockThreshold?: number;
      search?: string;
    },
  ) {
    const effectiveStoreId = query.storeId && query.storeId !== 'all' ? query.storeId : undefined;
    const rawExpiryInput: unknown = query.expiryAlertDays;
    const hasExplicitExpiryDays = rawExpiryInput !== undefined && rawExpiryInput !== '';
    let expiryWindowDays = 180;

    if (hasExplicitExpiryDays) {
      const rawExpiryDays = Number(rawExpiryInput);
      if (!Number.isFinite(rawExpiryDays) || rawExpiryDays < 0) {
        throw new BadRequestException('expiryAlertDays must be a non-negative finite number');
      }
      expiryWindowDays = Math.floor(rawExpiryDays);
    } else {
      const targetStore = effectiveStoreId
        ? await this.prisma.store?.findFirst?.({
            where: { id: effectiveStoreId, tenantId, isActive: true },
            select: { id: true, expiryAlertDays: true },
          })
        : await this.prisma.store?.findFirst?.({
            where: { tenantId, isActive: true },
            select: { id: true, expiryAlertDays: true },
            orderBy: { createdAt: 'asc' },
          });
      if (effectiveStoreId && !targetStore) {
        throw new NotFoundException(`Active store with ID "${effectiveStoreId}" not found for this tenant`);
      }
      if (targetStore?.expiryAlertDays && targetStore.expiryAlertDays > 0) {
        expiryWindowDays = targetStore.expiryAlertDays;
      }
    }

    const rawLowInput: unknown = query.lowStockThreshold;
    const rawLowThreshold =
      rawLowInput !== undefined && rawLowInput !== ''
        ? Number(rawLowInput)
        : 20;
    if (!Number.isFinite(rawLowThreshold) || rawLowThreshold < 0) {
      throw new BadRequestException('lowStockThreshold must be a non-negative finite number');
    }
    const defaultLowThreshold = Math.floor(rawLowThreshold);

    const compute = async () => {
      if (effectiveStoreId && hasExplicitExpiryDays) {
        const store = await this.prisma.store.findFirst({
          where: { id: effectiveStoreId, tenantId, isActive: true },
        });
        if (!store) {
          throw new NotFoundException(`Active store with ID "${effectiveStoreId}" not found for this tenant`);
        }
      }

    const products = await this.prisma.product.findMany({
      where: {
        tenantId,
        isActive: true,
        ...(query.search
          ? {
              OR: [
                { name: { contains: query.search, mode: 'insensitive' } },
                { genericName: { contains: query.search, mode: 'insensitive' } },
                { barcode: { contains: query.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        batches: {
          where: {
            tenantId,
            ...(effectiveStoreId ? { storeId: effectiveStoreId } : {}),
            OR: [{ quantityRemaining: { gt: 0 } }, { looseUnitsRemaining: { gt: 0 } }],
          },
          orderBy: { expiryDate: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    });

    const now = new Date();
    const cutoffDate = new Date(now.getTime() + expiryWindowDays * 24 * 60 * 60 * 1000);

    const aggregated = products.map((prod) => {
      const packSize = getPackSizeFromAttributes(prod.attributes);
      const totalStock = prod.batches.reduce((sum, b) => sum + b.quantityRemaining, 0);
      const looseUnitsRemaining = prod.batches.reduce(
        (sum, b) => sum + (b.looseUnitsRemaining ?? 0),
        0,
      );
      const totalLooseUnits = totalStock * packSize + looseUnitsRemaining;
      const equivalentPacksTotal = prod.batches.reduce(
        (sum, b) => sum + getBatchEquivalentPacks(b, packSize),
        0,
      );
      const totalPurchaseCost = prod.batches.reduce(
        (sum, b) => sum + getBatchEquivalentPacks(b, packSize) * Number(b.costPrice || 0),
        0,
      );
      const totalRetailValue = prod.batches.reduce(
        (sum, b) => sum + getBatchEquivalentPacks(b, packSize) * Number(b.sellPrice || 0),
        0,
      );
      const earliestBatch = prod.batches[0] || null;
      const avgCostPrice =
        equivalentPacksTotal > 0
          ? totalPurchaseCost / equivalentPacksTotal
          : earliestBatch
            ? Number(earliestBatch.costPrice || 0)
            : 0;
      const avgSellPrice =
        equivalentPacksTotal > 0
          ? totalRetailValue / equivalentPacksTotal
          : earliestBatch
            ? Number(earliestBatch.sellPrice || 0)
            : 0;

      let daysUntilEarliestExpiry: number | null = null;
      if (earliestBatch) {
        const diffMs = new Date(earliestBatch.expiryDate).getTime() - now.getTime();
        daysUntilEarliestExpiry = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      }

      const threshold = prod.lowStockThreshold ?? defaultLowThreshold;
      const isOutofStock = equivalentPacksTotal <= 0;
      const isLowStock = equivalentPacksTotal > 0 && totalStock <= threshold;
      const isExpiringSoon =
        earliestBatch !== null &&
        new Date(earliestBatch.expiryDate) <= cutoffDate;
      const isPriority = Boolean((prod.attributes as Record<string, unknown>)?.isPriority);
      const attrs = (prod.attributes as Record<string, unknown>) || {};
      const vendorName = (attrs.vendorName as string) || (earliestBatch ? ((earliestBatch as Record<string, unknown>)?.vendorName as string) : null) || null;
      const manufacturer = (attrs.manufacturer as string) || null;

      return {
        id: prod.id,
        name: prod.name,
        genericName: prod.genericName || null,
        category: prod.category,
        unit: prod.unit,
        packSize,
        barcode: prod.barcode || null,
        lowStockThreshold: threshold,
        totalStock,
        looseUnitsRemaining,
        totalLooseUnits,
        totalPurchaseCost: Number(totalPurchaseCost.toFixed(2)),
        totalRetailValue: Number(totalRetailValue.toFixed(2)),
        avgCostPrice: Number(avgCostPrice.toFixed(2)),
        avgSellPrice: Number(avgSellPrice.toFixed(2)),
        batchCount: prod.batches.length,
        earliestBatchNumber: earliestBatch ? earliestBatch.batchNumber : null,
        earliestExpiryDate: earliestBatch ? earliestBatch.expiryDate.toISOString() : null,
        daysUntilEarliestExpiry,
        isOutofStock,
        isLowStock,
        isExpiringSoon,
        isPriority,
        vendorName,
        manufacturer,
      };
    });

    // Filter if inStockOnly, lowStockOnly, expiringSoonOnly, priorityOnly or unstockedOnly specified
    let filtered = aggregated;
    if (query.inStockOnly) {
      filtered = filtered.filter((p) => !p.isOutofStock);
    }
    if (query.lowStockOnly) {
      filtered = filtered.filter((p) => p.isLowStock || p.isOutofStock);
    }
    if (query.expiringSoonOnly) {
      filtered = filtered.filter((p) => p.isExpiringSoon);
    }
    if (query.priorityOnly) {
      filtered = filtered.filter((p) => p.isPriority);
    }
    if ((query as any).unstockedOnly) {
      filtered = filtered.filter((p) => p.isOutofStock || p.batchCount === 0);
    }

    const totalCatalogItems = aggregated.length;
    const stockedCount = aggregated.filter((p) => !p.isOutofStock).length;
    const unstockedCount = totalCatalogItems - stockedCount;
    const priorityUnstockedCount = aggregated.filter(
      (p) => p.isPriority && (p.isOutofStock || p.batchCount === 0),
    ).length;
    const completionPercentage =
      totalCatalogItems > 0 ? Math.round((stockedCount / totalCatalogItems) * 100) : 100;

    // Financial valuation of all active inventory stock
    const totalPurchaseCost = aggregated.reduce((sum, p) => sum + p.totalPurchaseCost, 0);
    const totalRetailValue = aggregated.reduce((sum, p) => sum + p.totalRetailValue, 0);
    const totalStockUnits = aggregated.reduce((sum, p) => sum + p.totalStock, 0);
    const totalPotentialProfit = totalRetailValue - totalPurchaseCost;
    const potentialMarginPercent =
      totalRetailValue > 0
        ? Number(((totalPotentialProfit / totalRetailValue) * 100).toFixed(1))
        : 0;

      return {
        totalProducts: filtered.length,
        summary: {
          totalCatalogItems,
          stockedCount,
          unstockedCount,
          priorityUnstockedCount,
          completionPercentage,
          totalPurchaseCost: Number(totalPurchaseCost.toFixed(2)),
          totalRetailValue: Number(totalRetailValue.toFixed(2)),
          totalPotentialProfit: Number(totalPotentialProfit.toFixed(2)),
          potentialMarginPercent,
          totalStockUnits,
          outOfStockCount: aggregated.filter((p) => p.isOutofStock).length,
          lowStockCount: aggregated.filter((p) => p.isLowStock).length,
          expiringSoonCount: aggregated.filter((p) => p.isExpiringSoon).length,
          priorityCount: aggregated.filter((p) => p.isPriority).length,
        },
        products: filtered,
      };
    };

    if (query.search) {
      return compute();
    }

    const cacheKey = `inv:${tenantId}:store:${effectiveStoreId || 'all'}:agg:${query.lowStockOnly ? 'low' : ''}:${query.expiringSoonOnly ? 'exp' : ''}:${query.inStockOnly ? 'in' : ''}:${query.priorityOnly ? 'prio' : ''}:${query.unstockedOnly ? 'un' : ''}:${expiryWindowDays}:${defaultLowThreshold}`;
    return this.cache.wrap(cacheKey, 60, compute);
  }

  /**
   * Step 1.13 — Lookup product and active FEFO-ordered batches by barcode (delegated to ProductsService)
   */
  async lookupByBarcode(tenantId: string, barcode: string, storeId?: string) {
    return this.productsService.lookupByBarcode(tenantId, barcode, storeId);
  }

  /**
   * Step 4.1 — Expiry-Risk Forecasting
   * Compares active batch quantities against average daily sales velocity to predict
   * unsold stock at expiry date, financial capital at risk, and actionable intervention priority.
   */
  async getExpiryRiskForecast(
    tenantId: string,
    options?: {
      storeId?: string;
      timeframeDays?: number;
      riskFilter?: string;
      search?: string;
      limit?: number;
    },
  ) {
    const effectiveStoreId = options?.storeId && options?.storeId !== 'all' ? options.storeId : undefined;
    const timeframeDays = Math.max(7, Math.min(180, Number(options?.timeframeDays) || 30));
    const search = options?.search?.trim()?.toLowerCase();
    const riskFilter = options?.riskFilter?.toUpperCase();
    const limit = Math.max(1, Math.min(500, Number(options?.limit) || 100));

    const compute = async () => {
      // 1. Fetch active batches with quantityRemaining > 0
      const batches = await this.prisma.batch.findMany({
      where: {
        tenantId,
        ...(effectiveStoreId ? { storeId: effectiveStoreId } : {}),
        AND: [
          {
            OR: [{ quantityRemaining: { gt: 0 } }, { looseUnitsRemaining: { gt: 0 } }],
          },
          ...(search
            ? [
                {
                  OR: [
                    { batchNumber: { contains: search, mode: 'insensitive' as const } },
                    { product: { name: { contains: search, mode: 'insensitive' as const } } },
                    { product: { genericName: { contains: search, mode: 'insensitive' as const } } },
                    { product: { barcode: { contains: search, mode: 'insensitive' as const } } },
                  ],
                },
              ]
            : []),
        ],
      },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            genericName: true,
            category: true,
            unit: true,
            barcode: true,
            lowStockThreshold: true,
            attributes: true,
          },
        },
        store: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { expiryDate: 'asc' },
    });

    if (batches.length === 0) {
      return {
        timeframeDays,
        summary: {
          totalBatchesAnalyzed: 0,
          totalUnitsAtRisk: 0,
          totalCapitalAtRisk: 0,
          totalRetailPotentialLoss: 0,
          criticalBatchesCount: 0,
          highRiskBatchesCount: 0,
          moderateRiskBatchesCount: 0,
          tightWindowCount: 0,
          stagnantBatchesCount: 0,
          safeBatchesCount: 0,
        },
        batches: [],
      };
    }

    // 2. Collect unique productIds to aggregate store-specific stock-unit velocity in a single query
    const productIds = Array.from(new Set(batches.map((b) => b.productId)));
    const productPackSizeMap = new Map<string, number>();
    for (const batch of batches) {
      if (!productPackSizeMap.has(batch.productId)) {
        const rawPack = Number((batch.product.attributes as Record<string, unknown> | undefined)?.packSize);
        productPackSizeMap.set(
          batch.productId,
          Number.isInteger(rawPack) && rawPack > 0 ? rawPack : 1,
        );
      }
    }

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - timeframeDays);

    const recentSaleItems = await this.prisma.saleItem.findMany({
      where: {
        productId: { in: productIds },
        sale: {
          tenantId,
          ...(effectiveStoreId ? { storeId: effectiveStoreId } : {}),
          status: { not: 'VOIDED' },
          createdAt: { gte: cutoffDate },
        },
      },
      select: {
        productId: true,
        quantity: true,
        unitType: true,
        stockDeducted: true,
        looseUnitsDeducted: true,
        sale: {
          select: {
            storeId: true,
          },
        },
      },
    });

    const packSalesMap = new Map<string, number>();
    const unitSalesMap = new Map<string, number>();
    for (const item of recentSaleItems) {
      const key = `${item.sale.storeId}:${item.productId}`;
      const packSize = productPackSizeMap.get(item.productId) ?? 1;
      const isUnitSale = String(item.unitType || '').toUpperCase() === 'UNIT';
      const stockUnitsSold =
        (item.looseUnitsDeducted ?? 0) > 0
          ? item.looseUnitsDeducted / packSize
          : item.stockDeducted > 0
            ? item.stockDeducted
            : isUnitSale
              ? item.quantity / packSize
              : item.quantity;

      if (isUnitSale) {
        unitSalesMap.set(key, (unitSalesMap.get(key) || 0) + stockUnitsSold);
      } else {
        packSalesMap.set(key, (packSalesMap.get(key) || 0) + stockUnitsSold);
      }
    }

    const cursorDayByStoreProduct = new Map<string, number>();
    const now = new Date();
    const analyzedBatches = batches.map((batch) => {
      const packSize = productPackSizeMap.get(batch.productId) ?? 1;
      const sealedPacks = Math.max(0, batch.quantityRemaining);
      const looseEquiv =
        packSize > 1 ? Math.max(0, batch.looseUnitsRemaining ?? 0) / packSize : 0;
      const batchEquivPacks = getBatchEquivalentPacks(batch, packSize);
      const expiry = new Date(batch.expiryDate);
      const diffMs = expiry.getTime() - now.getTime();
      const daysUntilExpiry = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      const isExpired = daysUntilExpiry <= 0;

      const storeProdKey = `${batch.storeId}:${batch.productId}`;
      const rawPackSold = packSalesMap.get(storeProdKey) || 0;
      const rawUnitSold = unitSalesMap.get(storeProdKey) || 0;
      const rawTotalSold = rawPackSold + rawUnitSold;
      const totalUnitsSold = Math.round(rawTotalSold * 100) / 100;
      const rawPackVel = rawPackSold / timeframeDays;
      const rawUnitVel = rawUnitSold / timeframeDays;
      const rawVelocity = rawTotalSold / timeframeDays;
      const dailySalesVelocity = Math.round(rawVelocity * 100) / 100; // 2 decimal places

      const costPrice = Number(batch.costPrice);
      const sellPrice = Number(batch.sellPrice);

      let estimatedDaysToDeplete: number | null = null;
      let depletionDate: string | null = null;
      let projectedSoldBeforeExpiry = 0;
      let projectedUnsoldQuantity = Math.round(batchEquivPacks * 100) / 100;
      let riskScore = 0;
      let riskLevel:
        | 'EXPIRED'
        | 'CRITICAL_UNSOLD'
        | 'CRITICAL_NO_SALES'
        | 'HIGH_RISK'
        | 'MODERATE_RISK'
        | 'TIGHT_WINDOW'
        | 'STAGNANT'
        | 'SAFE' = 'SAFE';
      let actionRecommendation:
        | 'IMMEDIATE_QUARANTINE_OR_WRITEOFF'
        | 'AGGRESSIVE_MARKDOWN_NOW'
        | 'MARKDOWN_OR_VENDOR_RETURN'
        | 'APPLY_DISCOUNT_OR_BUNDLE'
        | 'PRIORITIZE_POS_PLACEMENT'
        | 'PUSH_PROMOTION_OR_TRANSFER'
        | 'MONITOR_VELOCITY'
        | 'MONITOR_SALES_TREND'
        | 'ON_TRACK_NO_ACTION' = 'ON_TRACK_NO_ACTION';
      let actionSummary = '';

      const effectiveBatchCanMove =
        sealedPacks > 0 ? rawVelocity > 0 : rawUnitVel > 0;

      if (isExpired) {
        riskScore = 100;
        riskLevel = 'EXPIRED';
        projectedSoldBeforeExpiry = 0;
        projectedUnsoldQuantity = Math.round(batchEquivPacks * 100) / 100;
        actionRecommendation = 'IMMEDIATE_QUARANTINE_OR_WRITEOFF';
        const expiredDaysAgo = Math.abs(daysUntilExpiry);
        actionSummary =
          expiredDaysAgo === 0
            ? 'Expires today. Quarantined for write-off or supplier return.'
            : `Expired ${expiredDaysAgo} day${expiredDaysAgo === 1 ? '' : 's'} ago. Quarantined for write-off or supplier return.`;
      } else if (!effectiveBatchCanMove) {
        projectedSoldBeforeExpiry = 0;
        projectedUnsoldQuantity = Math.round(batchEquivPacks * 100) / 100;
        if (daysUntilExpiry <= 90) {
          riskScore = 95;
          riskLevel = 'CRITICAL_NO_SALES';
          actionRecommendation = 'MARKDOWN_OR_VENDOR_RETURN';
          actionSummary = `Zero applicable sales in ${timeframeDays}d with only ${daysUntilExpiry}d left. Immediate return or 50%+ discount needed.`;
        } else if (daysUntilExpiry <= 180) {
          riskScore = 80;
          riskLevel = 'HIGH_RISK';
          actionRecommendation = 'PUSH_PROMOTION_OR_TRANSFER';
          actionSummary = `Zero applicable sales in ${timeframeDays}d. Initiate counter promotion or transfer to higher footfall store.`;
        } else {
          riskScore = 50;
          riskLevel = 'STAGNANT';
          actionRecommendation = 'MONITOR_VELOCITY';
          actionSummary = `Zero applicable sales in ${timeframeDays}d, but ${daysUntilExpiry}d shelf life remains. Monitor for movement.`;
        }
      } else {
        // Expiry-aware FEFO queue: track day cursor where earlier batches expire or sell out;
        // keep PACK demand restricted to sealed packs while UNIT demand can consume loose + sealed.
        const cursorDay = cursorDayByStoreProduct.get(storeProdKey) ?? 0;
        const availableSellingDays = Math.max(0, daysUntilExpiry - cursorDay);

        // Compute how many days this batch would take to deplete starting from cursorDay
        let batchDepletionDurationDays: number;
        if (looseEquiv <= 0) {
          batchDepletionDurationDays = sealedPacks / rawVelocity;
        } else if (sealedPacks <= 0) {
          batchDepletionDurationDays = rawUnitVel > 0 ? looseEquiv / rawUnitVel : Infinity;
        } else {
          const tLoose = rawUnitVel > 0 ? looseEquiv / rawUnitVel : Infinity;
          const sealedRemainingAfterLoose = Math.max(0, sealedPacks - rawPackVel * tLoose);
          if (tLoose === Infinity || sealedPacks <= rawPackVel * tLoose) {
            batchDepletionDurationDays = tLoose === Infinity ? Infinity : sealedPacks / rawPackVel;
          } else {
            batchDepletionDurationDays = tLoose + sealedRemainingAfterLoose / rawVelocity;
          }
        }

        // Compute projected sold within [cursorDay, daysUntilExpiry]
        let looseSold = 0;
        let sealedSold = 0;
        if (availableSellingDays > 0) {
          if (looseEquiv > 0) {
            const tLoose = rawUnitVel > 0 ? looseEquiv / rawUnitVel : Infinity;
            if (availableSellingDays <= tLoose) {
              looseSold = rawUnitVel * availableSellingDays;
              sealedSold = Math.min(sealedPacks, rawPackVel * availableSellingDays);
            } else {
              looseSold = looseEquiv;
              const sealedSoldDuringLoose = Math.min(sealedPacks, rawPackVel * tLoose);
              const remSealed = Math.max(0, sealedPacks - sealedSoldDuringLoose);
              const remDays = availableSellingDays - tLoose;
              sealedSold = sealedSoldDuringLoose + Math.min(remSealed, rawVelocity * remDays);
            }
          } else {
            sealedSold = Math.min(sealedPacks, rawVelocity * availableSellingDays);
          }
        }

        projectedSoldBeforeExpiry = Math.min(
          batchEquivPacks,
          Math.floor((looseSold + sealedSold) * 100) / 100,
        );
        projectedUnsoldQuantity = Math.max(
          0,
          Math.round((batchEquivPacks - projectedSoldBeforeExpiry) * 100) / 100,
        );
        const unsoldRatio = batchEquivPacks > 0 ? projectedUnsoldQuantity / batchEquivPacks : 0;

        if (Number.isFinite(batchDepletionDurationDays)) {
          estimatedDaysToDeplete = Math.ceil(cursorDay + batchDepletionDurationDays);
          const depDate = new Date();
          depDate.setDate(depDate.getDate() + estimatedDaysToDeplete);
          depletionDate = depDate.toISOString();
        }

        // Advance expiry-aware cursor: if batch sells out, advance by its depletion time;
        // if part expires unsold, expired remainder leaves stock on daysUntilExpiry so later batches sell after.
        const nextCursorDay =
          projectedUnsoldQuantity === 0 && Number.isFinite(batchDepletionDurationDays)
            ? cursorDay + batchDepletionDurationDays
            : Math.max(cursorDay, daysUntilExpiry);
        cursorDayByStoreProduct.set(storeProdKey, nextCursorDay);

        if (projectedUnsoldQuantity > 0) {
          // Will not sell out before expiry
          if (daysUntilExpiry <= 60) {
            riskScore = Math.min(99, Math.round(75 + unsoldRatio * 24));
            riskLevel = 'CRITICAL_UNSOLD';
            actionRecommendation = 'AGGRESSIVE_MARKDOWN_NOW';
            actionSummary = `Will expire with ~${projectedUnsoldQuantity} unsold units (${Math.round(unsoldRatio * 100)}% of stock). Urgent markdown required.`;
          } else if (daysUntilExpiry <= 120) {
            riskScore = Math.min(90, Math.round(60 + unsoldRatio * 30));
            riskLevel = 'HIGH_RISK';
            actionRecommendation = 'APPLY_DISCOUNT_OR_BUNDLE';
            actionSummary = `Depletion rate is too slow. Expected ~${projectedUnsoldQuantity} units unsold at expiry. Apply 20-30% discount.`;
          } else {
            riskScore = Math.min(75, Math.round(40 + unsoldRatio * 35));
            riskLevel = 'MODERATE_RISK';
            actionRecommendation = 'PRIORITIZE_POS_PLACEMENT';
            actionSummary = `Projected ~${projectedUnsoldQuantity} units unsold. Prioritize POS front-counter placement or bundle.`;
          }
        } else {
          // Will sell out before expiry
          const safetyBufferDays =
            estimatedDaysToDeplete !== null ? daysUntilExpiry - estimatedDaysToDeplete : daysUntilExpiry;
          if (safetyBufferDays <= 15) {
            riskScore = 35;
            riskLevel = 'TIGHT_WINDOW';
            actionRecommendation = 'MONITOR_SALES_TREND';
            actionSummary = `Sells out ${safetyBufferDays}d before expiry. Minor dip in velocity could risk waste.`;
          } else {
            riskScore = Math.max(5, Math.min(25, 30 - Math.round(safetyBufferDays / 10)));
            riskLevel = 'SAFE';
            actionRecommendation = 'ON_TRACK_NO_ACTION';
            actionSummary = `Healthy turnover: sells out ~${safetyBufferDays} days prior to expiry date.`;
          }
        }
      }

      const projectedLossAmount = Math.round(projectedUnsoldQuantity * costPrice * 100) / 100;
      const projectedRetailLossAmount = Math.round(projectedUnsoldQuantity * sellPrice * 100) / 100;

      return {
        id: batch.id,
        batchNumber: batch.batchNumber,
        storeId: batch.storeId,
        storeName: batch.store.name,
        productId: batch.productId,
        productName: batch.product.name,
        genericName: batch.product.genericName,
        category: batch.product.category,
        unit: batch.product.unit,
        barcode: batch.product.barcode,
        costPrice,
        sellPrice,
        quantityReceived: batch.quantityReceived,
        quantityRemaining: batch.quantityRemaining,
        looseUnitsRemaining: batch.looseUnitsRemaining ?? 0,
        expiryDate: batch.expiryDate.toISOString(),
        daysUntilExpiry,
        isExpired,
        dailySalesVelocity,
        totalUnitsSoldInTimeframe: totalUnitsSold,
        timeframeDays,
        estimatedDaysToDeplete,
        depletionDate,
        projectedSoldBeforeExpiry,
        projectedUnsoldQuantity,
        projectedLossAmount,
        projectedRetailLossAmount,
        riskScore,
        riskLevel,
        actionRecommendation,
        actionSummary,
      };
    });

    // Compute Summary across all active batches analyzed
    const summary = {
      totalBatchesAnalyzed: analyzedBatches.length,
      totalUnitsAtRisk: analyzedBatches
        .filter((b) => b.riskLevel !== 'SAFE')
        .reduce((sum, b) => sum + b.projectedUnsoldQuantity, 0),
      totalCapitalAtRisk: Math.round(
        analyzedBatches
          .filter((b) => b.riskLevel !== 'SAFE')
          .reduce((sum, b) => sum + b.projectedLossAmount, 0) * 100,
      ) / 100,
      totalRetailPotentialLoss: Math.round(
        analyzedBatches
          .filter((b) => b.riskLevel !== 'SAFE')
          .reduce((sum, b) => sum + b.projectedRetailLossAmount, 0) * 100,
      ) / 100,
      criticalBatchesCount: analyzedBatches.filter(
        (b) => b.riskLevel === 'CRITICAL_UNSOLD' || b.riskLevel === 'CRITICAL_NO_SALES' || b.riskLevel === 'EXPIRED',
      ).length,
      highRiskBatchesCount: analyzedBatches.filter((b) => b.riskLevel === 'HIGH_RISK').length,
      moderateRiskBatchesCount: analyzedBatches.filter((b) => b.riskLevel === 'MODERATE_RISK').length,
      tightWindowCount: analyzedBatches.filter((b) => b.riskLevel === 'TIGHT_WINDOW').length,
      stagnantBatchesCount: analyzedBatches.filter((b) => b.riskLevel === 'STAGNANT').length,
      safeBatchesCount: analyzedBatches.filter((b) => b.riskLevel === 'SAFE').length,
    };

    // Filter by risk tier if requested
    let filtered = analyzedBatches;
    if (riskFilter && riskFilter !== 'ALL') {
      if (riskFilter === 'CRITICAL') {
        filtered = filtered.filter(
          (b) => b.riskLevel === 'CRITICAL_UNSOLD' || b.riskLevel === 'CRITICAL_NO_SALES' || b.riskLevel === 'EXPIRED',
        );
      } else if (riskFilter === 'HIGH' || riskFilter === 'HIGH_RISK') {
        filtered = filtered.filter((b) => b.riskLevel === 'HIGH_RISK');
      } else if (riskFilter === 'MODERATE' || riskFilter === 'MODERATE_RISK') {
        filtered = filtered.filter((b) => b.riskLevel === 'MODERATE_RISK' || b.riskLevel === 'TIGHT_WINDOW');
      } else if (riskFilter === 'SAFE') {
        filtered = filtered.filter((b) => b.riskLevel === 'SAFE');
      } else if (riskFilter === 'STAGNANT') {
        filtered = filtered.filter((b) => b.riskLevel === 'STAGNANT' || b.dailySalesVelocity === 0);
      } else if (riskFilter === 'AT_RISK') {
        filtered = filtered.filter((b) => b.riskLevel !== 'SAFE');
      }
    }

    // Sort by riskScore DESC (highest risk first), then daysUntilExpiry ASC
    filtered.sort((a, b) => {
      if (b.riskScore !== a.riskScore) {
        return b.riskScore - a.riskScore;
      }
      return a.daysUntilExpiry - b.daysUntilExpiry;
    });

      return {
        timeframeDays,
        summary,
        batches: filtered.slice(0, limit),
      };
    };

    if (search) {
      return compute();
    }

    const cacheKey = `inv:${tenantId}:store:${effectiveStoreId || 'all'}:expiry:${timeframeDays}:${riskFilter || 'ALL'}:${limit}`;
    return this.cache.wrap(cacheKey, 180, compute);
  }
}



