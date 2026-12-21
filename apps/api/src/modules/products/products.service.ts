import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductDto } from './dtos/create-product.dto';
import { UpdateProductDto } from './dtos/update-product.dto';
import { QueryProductsDto } from './dtos/query-products.dto';
import { validateProductAttributes } from '@dispenco/types';
import { Prisma } from '@prisma/client';
import * as Papa from 'papaparse';
import { SearchService } from '../search/search.service';
import { RedisCacheService } from '../cache/redis-cache.service';
import { randomUUID } from 'node:crypto';
import {
  assertValidPackSizeInput,
  getPackSizeFromAttributes,
  MAX_PACK_SIZE,
  PG_INT_MAX,
} from '../../common/utils/stock-units.util';

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly searchService: SearchService,
    private readonly cache: RedisCacheService,
  ) {}

  private isExpiryDateBeforeToday(
    rawExpiry: string | Date,
    now = new Date(),
  ): { parsed: Date; isValid: boolean; isPast: boolean } {
    const parsed = rawExpiry instanceof Date ? rawExpiry : new Date(rawExpiry);
    if (isNaN(parsed.getTime())) {
      return { parsed, isValid: false, isPast: false };
    }
    const utcTodayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const parsedDayStart = Date.UTC(
      parsed.getUTCFullYear(),
      parsed.getUTCMonth(),
      parsed.getUTCDate(),
    );
    return { parsed, isValid: true, isPast: parsedDayStart < utcTodayStart };
  }

  /**
   * Create a new product and optional initial stock batch in a single flow
   */
  async createProduct(tenantId: string, dto: CreateProductDto) {
    const name = dto.name.trim();
    const category = dto.category.trim();
    const unit = dto.unit.trim();
    const cleanBarcode = dto.barcode?.trim() || null;
    if (cleanBarcode) {
      const existingWithBarcode = await this.prisma.product.findFirst({
        where: { tenantId, barcode: cleanBarcode },
      });
      if (existingWithBarcode) {
        throw new BadRequestException(
          `A product with barcode "${cleanBarcode}" already exists in your inventory ("${existingWithBarcode.name}")`
        );
      }
    }

    assertValidPackSizeInput(dto.attributes);

    const mergedAttributes: Record<string, unknown> = {
      ...((dto.attributes as Record<string, unknown>) || {}),
      ...(dto.rackNumber ? { rackNumber: dto.rackNumber.trim() } : {}),
      ...(dto.vendorName ? { vendorName: dto.vendorName.trim() } : {}),
      ...(dto.mfgDate ? { mfgDate: dto.mfgDate.trim() } : {}),
      ...(dto.purchaseInvoiceNumber ? { purchaseInvoiceNumber: dto.purchaseInvoiceNumber.trim() } : {}),
      ...(dto.purchaseInvoiceDate ? { purchaseInvoiceDate: dto.purchaseInvoiceDate.trim() } : {}),
    };

    if (Object.keys(mergedAttributes).length > 0) {
      const validation = validateProductAttributes(category, mergedAttributes);
      if (!validation.success) {
        console.error('Category Attributes Validation Error:', JSON.stringify(validation.error.flatten()));
        throw new BadRequestException({
          message: 'Invalid product category attributes',
          errors: validation.error.flatten(),
        });
      }
    }

    const product = await this.prisma.$transaction(async (tx) => {
      // 1. Create product catalog entry
      const createdProduct = await tx.product.create({
        data: {
          tenantId,
          name,
          genericName: dto.genericName?.trim() || null,
          category,
          unit,
          barcode: cleanBarcode,
          images: dto.images || [],
          taxCode: dto.taxCode?.trim() || null,
          isControlledSubstance: dto.isControlledSubstance ?? false,
          isActive: dto.isActive ?? true,
          lowStockThreshold: dto.lowStockThreshold ?? 10,
          attributes: (mergedAttributes as Prisma.InputJsonValue) || {},
        },
      });

      // 2. If initial stock is specified, validate required batch fields and create the initial Batch
      if (dto.initialStockQuantity !== undefined && dto.initialStockQuantity > 0) {
        if (
          dto.costPrice === undefined ||
          dto.costPrice === null ||
          dto.sellPrice === undefined ||
          dto.sellPrice === null ||
          !dto.expiryDate
        ) {
          throw new BadRequestException(
            'Purchase price, retail price (MRP), and expiry date are required when adding initial stock.'
          );
        }

        const expiryCheck = this.isExpiryDateBeforeToday(dto.expiryDate);
        if (!expiryCheck.isValid) {
          throw new BadRequestException('Invalid expiry date format. Please provide a valid date.');
        }

        if (expiryCheck.isPast) {
          throw new BadRequestException(
            'Expiry date cannot be in the past for new stock intake. Please select a valid future date.'
          );
        }
        const parsedExpiry = expiryCheck.parsed;
        // Find or fallback to primary store for tenant (deterministic oldest active store)
        let store: { id: string; name: string } | null = null;
        if (dto.storeId) {
          store = await tx.store.findFirst({
            where: { id: dto.storeId, tenantId, isActive: true },
          });
          if (!store) {
            throw new NotFoundException(`Active store with ID "${dto.storeId}" not found for this tenant`);
          }
        } else {
          store = await tx.store.findFirst({
            where: { tenantId, isActive: true },
            orderBy: { createdAt: 'asc' },
          });
          if (!store) {
            store = await tx.store.create({
              data: {
                tenantId,
                name: 'Main Pharmacy Store',
              },
            });
          }
        }

        const generatedBatchNumber =
          dto.batchNumber?.trim() ||
          `BN-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`;

        await tx.batch.create({
          data: {
            tenantId,
            storeId: store.id,
            productId: createdProduct.id,
            batchNumber: generatedBatchNumber,
            expiryDate: new Date(dto.expiryDate),
            costPrice: new Prisma.Decimal(dto.costPrice),
            sellPrice: new Prisma.Decimal(dto.sellPrice),
            quantityReceived: dto.initialStockQuantity,
            quantityRemaining: dto.initialStockQuantity,
          },
        });
      }

      return createdProduct;
    });

    const createdDetail = await this.getProductById(tenantId, product.id);
    await this.searchService.indexProduct(createdDetail);
    await this.cache.invalidateStoreInventory(tenantId);
    return createdDetail;
  }

  /**
   * Query products with pagination, search, category filter, and low stock status
   */
  async getProducts(tenantId: string, query: QueryProductsDto) {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    let meiliMatchedIds: string[] | null = null;
    if (query.search?.trim()) {
      const searchResult = await this.searchService.searchProductIds(tenantId, query.search.trim(), {
        category: query.category,
        limit: 150,
      });
      if (searchResult.isAvailable) {
        meiliMatchedIds = searchResult.productIds;
      }
    }

    const where: Prisma.ProductWhereInput = {
      tenantId,
      ...(query.category ? { category: query.category } : {}),
      ...(query.isControlledSubstance !== undefined
        ? { isControlledSubstance: query.isControlledSubstance }
        : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(meiliMatchedIds !== null
        ? { id: { in: meiliMatchedIds } }
        : query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { genericName: { contains: query.search, mode: 'insensitive' } },
              { barcode: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const effectiveStoreId = query.storeId && query.storeId !== 'all' ? query.storeId : undefined;
    if (effectiveStoreId) {
      const store = await this.prisma.store.findFirst({
        where: { id: effectiveStoreId, tenantId, isActive: true },
      });
      if (!store) {
        throw new NotFoundException(`Active store with ID "${effectiveStoreId}" not found for this tenant`);
      }
    }

    const now = new Date();
    const hundredEightyDaysFromNow = new Date();
    hundredEightyDaysFromNow.setDate(now.getDate() + 180);

    const storeBatchFilter = effectiveStoreId ? { storeId: effectiveStoreId } : {};
    const stockStatus = query.stockStatus ? query.stockStatus.trim().toUpperCase() : null;
    const activeStockBatchPredicate = {
      tenantId,
      OR: [{ quantityRemaining: { gt: 0 } }, { looseUnitsRemaining: { gt: 0 } }],
    };

    // Combine inStockOnly and stockStatus predicates cleanly using AND
    const batchPredicates: Prisma.ProductWhereInput[] = [];
    if (query.inStockOnly || stockStatus === 'IN_STOCK') {
      batchPredicates.push({
        batches: {
          some: {
            ...activeStockBatchPredicate,
            ...storeBatchFilter,
          },
        },
      });
    }
    if (stockStatus === 'OUT') {
      batchPredicates.push({
        batches: {
          none: {
            ...activeStockBatchPredicate,
            ...storeBatchFilter,
          },
        },
      });
    } else if (stockStatus === 'EXPIRED') {
      batchPredicates.push({
        batches: {
          some: {
            expiryDate: { lte: now },
            ...activeStockBatchPredicate,
            ...storeBatchFilter,
          },
        },
      });
    } else if (stockStatus === 'NEAR_EXPIRY') {
      batchPredicates.push({
        batches: {
          some: {
            expiryDate: { gt: now, lte: hundredEightyDaysFromNow },
            ...activeStockBatchPredicate,
            ...storeBatchFilter,
          },
        },
      });
    }
    if (batchPredicates.length === 1) {
      Object.assign(where, batchPredicates[0]);
    } else if (batchPredicates.length > 1) {
      where.AND = batchPredicates;
    }

    const rankMap =
      meiliMatchedIds && meiliMatchedIds.length > 0
        ? new Map(meiliMatchedIds.map((id, index) => [id, index]))
        : null;

    const batchInclude = {
      batches: {
        where: {
          ...activeStockBatchPredicate,
          ...(effectiveStoreId ? { storeId: effectiveStoreId } : {}),
        },
        orderBy: { expiryDate: 'asc' as const },
      },
    };

    let total = 0;
    let rawProducts: Array<any> = [];

    if (stockStatus === 'LOW') {
      // Compute stock sums in PostgreSQL first, filter low-stock IDs, then load batches only for the current page
      await this.prisma.$transaction(
        async (tx) => {
          const [candidates, stockSums] = await Promise.all([
            tx.product.findMany({
              where,
              orderBy: { createdAt: 'desc' },
              select: { id: true, lowStockThreshold: true },
            }),
            tx.batch.groupBy({
              by: ['productId'],
              where: {
                ...activeStockBatchPredicate,
                ...storeBatchFilter,
              },
              _sum: { quantityRemaining: true, looseUnitsRemaining: true },
            }),
          ]);

          const stockMap = new Map(
            stockSums.map((s) => [
              s.productId,
              {
                packs: s._sum.quantityRemaining ?? 0,
                loose: s._sum.looseUnitsRemaining ?? 0,
              },
            ]),
          );
          let lowIds = candidates
            .filter((c) => {
              const entry = stockMap.get(c.id);
              if (!entry) return false;
              const hasAnyStock = entry.packs > 0 || entry.loose > 0;
              return hasAnyStock && entry.packs <= c.lowStockThreshold;
            })
            .map((c) => c.id);

          if (rankMap) {
            lowIds = lowIds.sort((a, b) => (rankMap.get(a) ?? 9999) - (rankMap.get(b) ?? 9999));
          }

          total = lowIds.length;
          const pageIds = lowIds.slice(skip, skip + limit);
          if (pageIds.length > 0) {
            rawProducts = await tx.product.findMany({
              where: { tenantId, id: { in: pageIds } },
              include: batchInclude,
            });
            const idOrder = new Map(pageIds.map((id, idx) => [id, idx]));
            rawProducts.sort((a, b) => (idOrder.get(a.id) ?? 9999) - (idOrder.get(b.id) ?? 9999));
          }
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
      );
    } else if (rankMap) {
      // Preserve Meilisearch relevance order before slicing the requested page
      const matchedIdRows = await this.prisma.product.findMany({
        where,
        select: { id: true },
      });
      const sortedIds = matchedIdRows
        .map((r) => r.id)
        .sort((a, b) => (rankMap.get(a) ?? 9999) - (rankMap.get(b) ?? 9999));

      total = sortedIds.length;
      const pageIds = sortedIds.slice(skip, skip + limit);
      if (pageIds.length > 0) {
        rawProducts = await this.prisma.product.findMany({
          where: { tenantId, id: { in: pageIds } },
          include: batchInclude,
        });
        rawProducts.sort((a, b) => (rankMap.get(a.id) ?? 9999) - (rankMap.get(b.id) ?? 9999));
      }
    } else {
      const [totalRaw, fetchedProducts] = await Promise.all([
        this.prisma.product.count({ where }),
        this.prisma.product.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' },
          include: batchInclude,
        }),
      ]);
      total = totalRaw;
      rawProducts = fetchedProducts;
    }

    // For products with 0 active batches on this page, load the single latest historical batch in one bulk query
    const outOfStockIds = rawProducts.filter((p) => p.batches.length === 0).map((p) => p.id);
    let fallbackBatchMap = new Map<string, any>();
    if (outOfStockIds.length > 0) {
      const fallbackBatches = await this.prisma.batch.findMany({
        where: {
          tenantId,
          productId: { in: outOfStockIds },
          ...(effectiveStoreId ? { storeId: effectiveStoreId } : {}),
        },
        distinct: ['productId'],
        orderBy: [{ productId: 'asc' }, { createdAt: 'desc' }],
      });
      fallbackBatchMap = new Map(fallbackBatches.map((b) => [b.productId, b]));
    }

    const paginatedItems = rawProducts.map((product) => {
      const packSize = getPackSizeFromAttributes(product.attributes);
      const activeStockBatches = product.batches.filter(
        (b: any) => b.quantityRemaining > 0 || (b.looseUnitsRemaining ?? 0) > 0,
      );
      const nonExpiredBatches = activeStockBatches.filter((b: any) => new Date(b.expiryDate) > now);
      const expiredBatches = activeStockBatches.filter((b: any) => new Date(b.expiryDate) <= now);

      const sellableStock = nonExpiredBatches.reduce((sum: number, b: any) => sum + b.quantityRemaining, 0);
      const expiredStock = expiredBatches.reduce((sum: number, b: any) => sum + b.quantityRemaining, 0);
      const sellableLooseUnitsRemaining = nonExpiredBatches.reduce(
        (sum: number, b: any) => sum + (b.looseUnitsRemaining ?? 0),
        0,
      );
      const expiredLooseUnitsRemaining = expiredBatches.reduce(
        (sum: number, b: any) => sum + (b.looseUnitsRemaining ?? 0),
        0,
      );
      const looseUnitsRemaining = sellableLooseUnitsRemaining + expiredLooseUnitsRemaining;
      const totalStock = sellableStock + expiredStock;
      const totalLooseUnits = totalStock * packSize + looseUnitsRemaining;
      const sellableLooseUnits = sellableStock * packSize + sellableLooseUnitsRemaining;
      const isLowStock = (totalStock > 0 || looseUnitsRemaining > 0) && totalStock <= product.lowStockThreshold;
      const fallbackBatch = fallbackBatchMap.get(product.id) || null;
      const fefoBatch = nonExpiredBatches[0] || activeStockBatches[0] || fallbackBatch || product.batches[0] || null;

      const batchCount = product.batches.length > 0 ? product.batches.length : (fallbackBatch ? 1 : 0);
      const expiredBatchCount = expiredBatches.length;
      const nearExpiryBatchCount = nonExpiredBatches.filter((b: any) => {
        const exp = new Date(b.expiryDate);
        return exp <= hundredEightyDaysFromNow;
      }).length;

      return {
        ...product,
        totalStock,
        sellableStock,
        expiredStock,
        looseUnitsRemaining,
        sellableLooseUnitsRemaining,
        totalLooseUnits,
        sellableLooseUnits,
        isLowStock,
        batchCount,
        expiredBatchCount,
        nearExpiryBatchCount,
        latestCostPrice: fefoBatch ? Number(fefoBatch.costPrice) : null,
        latestSellPrice: fefoBatch ? Number(fefoBatch.sellPrice) : null,
        nearestExpiryDate: fefoBatch ? fefoBatch.expiryDate : null,
      };
    });

    const totalPages = Math.ceil(total / limit) || 1;

    return {
      data: paginatedItems,
      meta: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  /**
   * Alias for getProducts
   */
  async findAllProducts(tenantId: string, query: QueryProductsDto) {
    return this.getProducts(tenantId, query);
  }

  /**
   * Get a single product by ID with stock batches
   */
  async getProductById(tenantId: string, id: string, storeId?: string) {
    const effectiveStoreId = storeId && storeId !== 'all' ? storeId : undefined;
    if (effectiveStoreId) {
      const store = await this.prisma.store.findFirst({
        where: { id: effectiveStoreId, tenantId, isActive: true },
      });
      if (!store) {
        throw new NotFoundException(`Active store with ID "${effectiveStoreId}" not found for this tenant`);
      }
    }

    const product = await this.prisma.product.findFirst({
      where: { id, tenantId },
      include: {
        batches: {
          where: {
            tenantId,
            ...(effectiveStoreId ? { storeId: effectiveStoreId } : {}),
          },
          orderBy: { expiryDate: 'asc' },
        },
      },
    });

    if (!product) {
      throw new NotFoundException(`Product with ID "${id}" not found`);
    }

    const now = new Date();
    const packSize = getPackSizeFromAttributes(product.attributes);
    const activeStockBatches = product.batches.filter(
      (b) => b.quantityRemaining > 0 || (b.looseUnitsRemaining ?? 0) > 0,
    );
    const nonExpiredBatches = activeStockBatches.filter((b) => new Date(b.expiryDate) > now);
    const expiredBatches = activeStockBatches.filter((b) => new Date(b.expiryDate) <= now);

    const sellableStock = nonExpiredBatches.reduce((sum, b) => sum + b.quantityRemaining, 0);
    const expiredStock = expiredBatches.reduce((sum, b) => sum + b.quantityRemaining, 0);
    const sellableLooseUnitsRemaining = nonExpiredBatches.reduce(
      (sum, b) => sum + (b.looseUnitsRemaining ?? 0),
      0,
    );
    const expiredLooseUnitsRemaining = expiredBatches.reduce(
      (sum, b) => sum + (b.looseUnitsRemaining ?? 0),
      0,
    );
    const looseUnitsRemaining = sellableLooseUnitsRemaining + expiredLooseUnitsRemaining;
    const totalStock = sellableStock + expiredStock;
    const totalLooseUnits = totalStock * packSize + looseUnitsRemaining;
    const sellableLooseUnits = sellableStock * packSize + sellableLooseUnitsRemaining;
    const isLowStock = (totalStock > 0 || looseUnitsRemaining > 0) && totalStock <= product.lowStockThreshold;
    const latestHistoricalBatch =
      activeStockBatches.length === 0 && product.batches.length > 0
        ? [...product.batches].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]
        : null;
    const fefoBatch = nonExpiredBatches[0] || activeStockBatches[0] || latestHistoricalBatch || null;

    return {
      ...product,
      totalStock,
      sellableStock,
      expiredStock,
      looseUnitsRemaining,
      sellableLooseUnitsRemaining,
      totalLooseUnits,
      sellableLooseUnits,
      isLowStock,
      expiredBatchCount: expiredBatches.length,
      latestCostPrice: fefoBatch ? Number(fefoBatch.costPrice) : null,
      latestSellPrice: fefoBatch ? Number(fefoBatch.sellPrice) : null,
      nearestExpiryDate: fefoBatch ? fefoBatch.expiryDate : null,
    };
  }

  /**
   * Alias for getProductById
   */
  async findOneProduct(tenantId: string, id: string, storeId?: string) {
    return this.getProductById(tenantId, id, storeId);
  }

  /**
   * Update catalog product details
   */
  async updateProduct(tenantId: string, id: string, dto: UpdateProductDto) {
    if (dto.name === null) {
      throw new BadRequestException('Product name cannot be blank');
    }
    if (dto.category === null) {
      throw new BadRequestException('Category cannot be blank');
    }
    if (dto.unit === null) {
      throw new BadRequestException('Unit of measure cannot be blank');
    }

    const normalizedName = typeof dto.name === 'string' ? dto.name.trim() : undefined;
    const normalizedCategory = typeof dto.category === 'string' ? dto.category.trim() : undefined;
    const normalizedUnit = typeof dto.unit === 'string' ? dto.unit.trim() : undefined;

    if (normalizedName !== undefined && !normalizedName) {
      throw new BadRequestException('Product name cannot be blank');
    }
    if (normalizedCategory !== undefined && !normalizedCategory) {
      throw new BadRequestException('Category cannot be blank');
    }
    if (normalizedUnit !== undefined && !normalizedUnit) {
      throw new BadRequestException('Unit of measure cannot be blank');
    }

    const updatedId = await this.prisma.$transaction(async (tx) => {
      if (typeof (tx as any).$queryRawUnsafe === 'function') {
        await tx.$queryRawUnsafe(
          `SELECT "id" FROM "Product" WHERE "id" = $1 AND "tenantId" = $2 FOR NO KEY UPDATE`,
          id,
          tenantId,
        );
      }

      const existingProduct = await tx.product.findFirst({
        where: { id, tenantId },
      });
      if (!existingProduct) {
        throw new NotFoundException(`Product with ID "${id}" not found`);
      }

      const cleanBarcode = dto.barcode !== undefined ? (dto.barcode?.trim() || null) : undefined;
      if (cleanBarcode && cleanBarcode !== existingProduct.barcode) {
        const existingWithBarcode = await tx.product.findFirst({
          where: { tenantId, barcode: cleanBarcode, id: { not: id } },
        });
        if (existingWithBarcode) {
          throw new BadRequestException(
            `A product with barcode "${cleanBarcode}" already exists in your inventory ("${existingWithBarcode.name}")`
          );
        }
      }

      assertValidPackSizeInput(dto.attributes);

      const incomingAttrs = (dto.attributes as Record<string, unknown>) || {};
      const existingAttrs = (existingProduct.attributes as Record<string, unknown>) || {};
      const mergedAttributes: Record<string, unknown> = {
        ...existingAttrs,
        ...incomingAttrs,
        ...(dto.isPriority !== undefined ? { isPriority: dto.isPriority } : {}),
        ...(dto.rackNumber !== undefined ? { rackNumber: dto.rackNumber?.trim() || null } : {}),
        ...(dto.vendorName !== undefined ? { vendorName: dto.vendorName?.trim() || null } : {}),
        ...(dto.mfgDate !== undefined ? { mfgDate: dto.mfgDate?.trim() || null } : {}),
        ...(dto.purchaseInvoiceNumber !== undefined
          ? { purchaseInvoiceNumber: dto.purchaseInvoiceNumber?.trim() || null }
          : {}),
        ...(dto.purchaseInvoiceDate !== undefined
          ? { purchaseInvoiceDate: dto.purchaseInvoiceDate?.trim() || null }
          : {}),
      };

      const category = normalizedCategory || existingProduct.category || 'GENERAL_ITEM';
      const hasIncomingPackSize = Object.prototype.hasOwnProperty.call(incomingAttrs, 'packSize');
      const existingRawPackSize = Number(existingAttrs.packSize);
      const hasValidExistingPackSize =
        existingAttrs.packSize === undefined ||
        existingAttrs.packSize === null ||
        existingAttrs.packSize === '' ||
        (Number.isInteger(existingRawPackSize) &&
          existingRawPackSize >= 1 &&
          existingRawPackSize <= MAX_PACK_SIZE);
      const attributesForValidation =
        !hasIncomingPackSize && !hasValidExistingPackSize
          ? { ...mergedAttributes, packSize: undefined }
          : mergedAttributes;
      const validation = validateProductAttributes(category, attributesForValidation);

      if (!validation.success) {
        throw new BadRequestException({
          message: 'Invalid product category attributes',
          errors: validation.error.flatten(),
        });
      }

      const oldPackSize = getPackSizeFromAttributes(existingAttrs);
      const newPackSize = getPackSizeFromAttributes(mergedAttributes);
      if (newPackSize !== oldPackSize) {
        const batchWithLoose = await tx.batch.findFirst({
          where: {
            productId: id,
            tenantId,
            looseUnitsRemaining: { gt: 0 },
          },
          select: { id: true, batchNumber: true, looseUnitsRemaining: true },
        });
        if (batchWithLoose) {
          throw new BadRequestException(
            `Cannot change Units per Pack while Batch #${batchWithLoose.batchNumber} has ${batchWithLoose.looseUnitsRemaining} loose unit(s) remaining. Finish or recount that batch first.`,
          );
        }
      }

      const updateResult = await tx.product.updateMany({
        where: { id, tenantId },
        data: {
          ...(normalizedName !== undefined ? { name: normalizedName } : {}),
          ...(dto.genericName !== undefined ? { genericName: dto.genericName?.trim() || null } : {}),
          ...(normalizedCategory !== undefined ? { category: normalizedCategory } : {}),
          ...(normalizedUnit !== undefined ? { unit: normalizedUnit } : {}),
          ...(dto.barcode !== undefined ? { barcode: cleanBarcode } : {}),
          ...(dto.images ? { images: dto.images } : {}),
          ...(dto.taxCode !== undefined ? { taxCode: dto.taxCode?.trim() || null } : {}),
          ...(dto.isControlledSubstance !== undefined ? { isControlledSubstance: dto.isControlledSubstance } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          ...(dto.lowStockThreshold !== undefined ? { lowStockThreshold: dto.lowStockThreshold } : {}),
          attributes: (mergedAttributes as Prisma.InputJsonValue) || {},
        },
      });

      if (updateResult.count === 0) {
        throw new NotFoundException(`Product with ID "${id}" not found`);
      }

      return id;
    });

    const updated = await this.getProductById(tenantId, updatedId);
    await this.searchService.indexProduct(updated);
    await this.cache.invalidateStoreInventory(tenantId);
    return updated;
  }

  /**
   * Lookup product and active FEFO-ordered batches by barcode
   */
  async lookupByBarcode(tenantId: string, barcode: string, storeId?: string) {
    const cleanBarcode = barcode.trim();
    if (!cleanBarcode) {
      throw new BadRequestException('Barcode parameter is required');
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

    const product = await this.prisma.product.findFirst({
      where: { tenantId, barcode: cleanBarcode, isActive: true },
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
    });

    if (!product) {
      throw new NotFoundException(`No product found with barcode "${cleanBarcode}"`);
    }

    const now = new Date();
    const packSize = getPackSizeFromAttributes(product.attributes);
    const formattedBatches = product.batches.map((batch) => {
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
      };
    });

    const nonExpiredBatches = formattedBatches.filter((b) => !b.isExpired);
    const expiredBatches = formattedBatches.filter((b) => b.isExpired);
    const sellableStock = nonExpiredBatches.reduce((sum, b) => sum + b.quantityRemaining, 0);
    const expiredStock = expiredBatches.reduce((sum, b) => sum + b.quantityRemaining, 0);
    const sellableLooseUnitsRemaining = nonExpiredBatches.reduce(
      (sum, b) => sum + (b.looseUnitsRemaining ?? 0),
      0,
    );
    const expiredLooseUnitsRemaining = expiredBatches.reduce(
      (sum, b) => sum + (b.looseUnitsRemaining ?? 0),
      0,
    );
    const looseUnitsRemaining = sellableLooseUnitsRemaining + expiredLooseUnitsRemaining;
    const totalStock = sellableStock + expiredStock;
    const totalLooseUnits = totalStock * packSize + looseUnitsRemaining;
    const sellableLooseUnits = sellableStock * packSize + sellableLooseUnitsRemaining;
    const isLowStock = (totalStock > 0 || looseUnitsRemaining > 0) && totalStock <= product.lowStockThreshold;
    const fefoBatch = nonExpiredBatches[0] || formattedBatches[0] || null;

    return {
      success: true,
      product: {
        id: product.id,
        name: product.name,
        genericName: product.genericName,
        category: product.category,
        unit: product.unit,
        barcode: product.barcode,
        images: product.images,
        taxCode: product.taxCode,
        isControlledSubstance: product.isControlledSubstance,
        isActive: product.isActive,
        lowStockThreshold: product.lowStockThreshold,
        attributes: product.attributes,
        totalStock,
        sellableStock,
        expiredStock,
        looseUnitsRemaining,
        sellableLooseUnitsRemaining,
        totalLooseUnits,
        sellableLooseUnits,
        expiredBatchCount: expiredBatches.length,
        isLowStock,
        latestCostPrice: fefoBatch ? fefoBatch.costPrice : null,
        latestSellPrice: fefoBatch ? fefoBatch.sellPrice : null,
        nearestExpiryDate: fefoBatch ? fefoBatch.expiryDate : null,
      },
      batches: formattedBatches,
    };
  }

  /**
   * Soft delete / deactivate a product
   */
  async deleteProduct(tenantId: string, id: string) {
    const updateResult = await this.prisma.product.updateMany({
      where: { id, tenantId },
      data: { isActive: false },
    });

    if (updateResult.count === 0) {
      throw new NotFoundException(`Product with ID "${id}" not found`);
    }

    await this.searchService.removeProduct(id);
    await this.cache.invalidateStoreInventory(tenantId);

    return {
      success: true,
      message: 'Product deactivated successfully',
    };
  }

  /**
   * Parse CSV content and validate rows for catalog import preview
   */
  async parseCsvImport(
    tenantId: string,
    csvContent: string,
    columnMapping?: Record<string, string>,
  ) {
    if (!csvContent || !csvContent.trim()) {
      throw new BadRequestException('CSV file content is empty');
    }

    const parsed = Papa.parse<Record<string, string>>(csvContent, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => header.trim(),
    });

    if (parsed.errors && parsed.errors.length > 0 && parsed.data.length === 0) {
      throw new BadRequestException(`Failed to parse CSV file: ${parsed.errors[0]?.message}`);
    }

    const headers = parsed.meta.fields || [];

    const getFieldValue = (row: Record<string, string>, targetField: string): string => {
      if (columnMapping && columnMapping[targetField]) {
        const mappedHeader = columnMapping[targetField];
        if (row[mappedHeader] !== undefined) {
          return row[mappedHeader]?.trim() || '';
        }
      }

      const targetLower = targetField.toLowerCase();
      const rowKeys = Object.keys(row);
      const exactKey = rowKeys.find(
        (key) => key.toLowerCase().replace(/[^a-z0-9]/g, '') === targetLower,
      );
      if (exactKey) {
        return row[exactKey]?.trim() || '';
      }

      const matchedKey = rowKeys.find((key) => {
        const keyLower = key.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (targetLower === 'name') {
          return keyLower.includes('name') || keyLower.includes('title') || keyLower.includes('item') || keyLower.includes('medicine');
        }
        if (targetLower === 'genericname') return keyLower.includes('generic') || keyLower.includes('salt') || keyLower.includes('formula');
        if (targetLower === 'unitprice') {
          if (keyLower.includes('cost') || keyLower.includes('purchase') || keyLower.includes('wholesale')) {
            return false;
          }
          return (
            keyLower.includes('unitprice') ||
            keyLower.includes('sellprice') ||
            keyLower.includes('sellingprice') ||
            keyLower.includes('retailprice') ||
            keyLower === 'mrp' ||
            keyLower.includes('mrp') ||
            keyLower.includes('price')
          );
        }
        if (targetLower === 'costprice') {
          return (
            keyLower.includes('costprice') ||
            keyLower.includes('purchaseprice') ||
            keyLower.includes('wholesale') ||
            keyLower.includes('cost')
          );
        }
        if (targetLower === 'category') return keyLower.includes('category') || keyLower.includes('type') || keyLower.includes('group');
        if (targetLower === 'unit') return keyLower === 'unit' || keyLower.includes('pack') || keyLower.includes('uom');
        if (targetLower === 'barcode') return keyLower.includes('barcode') || keyLower.includes('upc') || keyLower.includes('ean');
        if (targetLower === 'initialstock') {
          if (keyLower.includes('lowstock') || keyLower.includes('threshold') || keyLower.includes('reorder')) {
            return false;
          }
          return keyLower.includes('initialstock') || keyLower.includes('stock') || keyLower.includes('qty') || keyLower.includes('quantity');
        }
        if (targetLower === 'batchnumber') return keyLower.includes('batch') || keyLower.includes('lot');
        if (targetLower === 'expirydate') return keyLower.includes('exp') || keyLower.includes('expiry');
        if (targetLower === 'manufacturer') return keyLower.includes('manufacturer') || keyLower.includes('company') || keyLower.includes('vendor') || keyLower.includes('brand');
        if (targetLower === 'racknumber') return keyLower.includes('rack') || keyLower.includes('shelf') || keyLower.includes('location');
        if (targetLower === 'lowstockthreshold') {
          return keyLower.includes('threshold') || keyLower.includes('reorder') || keyLower.includes('lowstock');
        }
        if (targetLower === 'strength') return keyLower.includes('strength') || keyLower.includes('dose');
        if (targetLower === 'dosageform') return keyLower.includes('form') || keyLower.includes('dosage');
        if (targetLower === 'iscontrolledsubstance') return keyLower.includes('controlled') || keyLower.includes('schedule') || keyLower.includes('narcotic');
        if (targetLower === 'prescriptionrequired') return keyLower.includes('prescription') || keyLower.includes('rx');
        return false;
      });

      return matchedKey ? (row[matchedKey]?.trim() || '') : '';
    };

    // Optimized barcode check: query only barcodes in the uploaded CSV instead of loading all tenant products
    const fileBarcodes = parsed.data
      .map((row) => getFieldValue(row, 'barcode'))
      .filter((b) => Boolean(b && b.trim()));

    const existingProducts = fileBarcodes.length > 0
      ? await this.prisma.product.findMany({
          where: { tenantId, barcode: { in: fileBarcodes } },
          select: { barcode: true, name: true },
        })
      : [];
    const existingBarcodes = new Set(
      existingProducts.map((p) => p.barcode).filter(Boolean) as string[],
    );

    const rowsPreview: Array<{
      rowNumber: number;
      status: 'VALID' | 'INVALID';
      data: {
        name: string;
        genericName?: string;
        category: string;
        unit: string;
        unitPrice: number;
        costPrice?: number;
        sku?: string;
        barcode?: string;
        initialStockQuantity?: number;
        batchNumber?: string;
        expiryDate?: string;
        manufacturer?: string;
        vendorName?: string;
        rackNumber?: string;
        lowStockThreshold?: number;
        strength?: string;
        dosageForm?: string;
        isControlledSubstance?: boolean;
        prescriptionRequired?: boolean;
        isPriority?: boolean;
      };
      errors: string[];
    }> = [];

    const seenBarcodesInFile = new Set<string>();
    let validCount = 0;
    let invalidCount = 0;
    const now = new Date();

    parsed.data.forEach((row, index) => {
      const rowNumber = index + 1;
      const errors: string[] = [];

      const rawName = getFieldValue(row, 'name');
      const rawGenericName = getFieldValue(row, 'genericname');
      const rawCategory = getFieldValue(row, 'category');
      const rawUnitPrice = getFieldValue(row, 'unitprice');
      const rawCostPrice = getFieldValue(row, 'costprice');
      const rawBarcode = getFieldValue(row, 'barcode');
      const rawStock = getFieldValue(row, 'initialstock');
      const rawBatch = getFieldValue(row, 'batchnumber');
      const rawExpiry = getFieldValue(row, 'expirydate');
      const rawUnit = getFieldValue(row, 'unit');
      const rawManufacturer = getFieldValue(row, 'manufacturer');
      const rawRackNumber = getFieldValue(row, 'racknumber');
      const rawThreshold = getFieldValue(row, 'lowstockthreshold');
      const rawStrength = getFieldValue(row, 'strength');
      const rawDosageForm = getFieldValue(row, 'dosageform');
      const rawControlled = getFieldValue(row, 'iscontrolledsubstance');
      const rawRx = getFieldValue(row, 'prescriptionrequired');

      if (!rawName || rawName.length < 2) {
        errors.push('Product name is required (minimum 2 characters)');
      }

      const unitPrice = rawUnitPrice ? Number(rawUnitPrice) : Number.NaN;
      if (!rawUnitPrice || !Number.isFinite(unitPrice) || unitPrice < 0) {
        errors.push('Unit price (MRP) must be a valid non-negative number');
      }

      let costPrice: number | undefined = undefined;
      if (rawCostPrice) {
        const parsedCost = Number(rawCostPrice);
        if (!Number.isFinite(parsedCost) || parsedCost < 0) {
          errors.push('Cost price must be a valid non-negative number');
        } else {
          costPrice = parsedCost;
        }
      }

      if (rawBarcode) {
        if (existingBarcodes.has(rawBarcode)) {
          errors.push(`Barcode "${rawBarcode}" already exists in database`);
        } else if (seenBarcodesInFile.has(rawBarcode)) {
          errors.push(`Duplicate barcode "${rawBarcode}" found within file`);
        } else {
          seenBarcodesInFile.add(rawBarcode);
        }
      }

      const initialStock = rawStock ? Number(rawStock) : 0;
      if (rawStock && (!Number.isInteger(initialStock) || initialStock < 0 || initialStock > PG_INT_MAX)) {
        errors.push(`Initial stock quantity must be a non-negative integer up to ${PG_INT_MAX}`);
      }

      if (rawExpiry) {
        const expiryCheck = this.isExpiryDateBeforeToday(rawExpiry, now);
        if (!expiryCheck.isValid) {
          errors.push('Expiry date format is invalid');
        } else if (initialStock > 0 && expiryCheck.isPast) {
          errors.push('Expiry date cannot be in the past for opening stock');
        }
      }

      const lowStockThreshold = rawThreshold ? Number(rawThreshold) : 10;
      if (
        rawThreshold &&
        (!Number.isInteger(lowStockThreshold) || lowStockThreshold < 0 || lowStockThreshold > PG_INT_MAX)
      ) {
        errors.push(`Low stock alert threshold must be a non-negative integer up to ${PG_INT_MAX}`);
      }

      const category = rawCategory
        ? rawCategory.toUpperCase().replace(/\s+/g, '_')
        : 'GENERAL_ITEM';

      const unit = rawUnit ? rawUnit.toUpperCase() : 'PACK';

      const isControlledSubstance = rawControlled ? ['true', '1', 'yes'].includes(rawControlled.toLowerCase()) : false;
      const prescriptionRequired = rawRx ? ['true', '1', 'yes'].includes(rawRx.toLowerCase()) : false;

      const status = errors.length === 0 ? 'VALID' : 'INVALID';
      if (status === 'VALID') validCount++;
      else invalidCount++;

      rowsPreview.push({
        rowNumber,
        status,
        data: {
          name: rawName || `Row ${rowNumber}`,
          ...(rawGenericName ? { genericName: rawGenericName } : {}),
          category,
          unit,
          unitPrice: Number.isFinite(unitPrice) && unitPrice >= 0 ? unitPrice : 0,
          ...(costPrice !== undefined ? { costPrice } : {}),
          ...(rawBarcode ? { barcode: rawBarcode } : {}),
          ...(initialStock > 0 ? { initialStockQuantity: initialStock } : {}),
          ...(rawBatch ? { batchNumber: rawBatch } : {}),
          ...(rawExpiry ? { expiryDate: rawExpiry } : {}),
          ...(rawManufacturer ? { manufacturer: rawManufacturer, vendorName: rawManufacturer } : {}),
          ...(rawRackNumber ? { rackNumber: rawRackNumber } : {}),
          ...(lowStockThreshold !== 10 ? { lowStockThreshold } : {}),
          ...(rawStrength ? { strength: rawStrength } : {}),
          ...(rawDosageForm ? { dosageForm: rawDosageForm } : {}),
          ...(isControlledSubstance ? { isControlledSubstance } : {}),
          ...(prescriptionRequired ? { prescriptionRequired } : {}),
          isPriority: true,
        },
        errors,
      });
    });

    return {
      success: true,
      summary: {
        totalRows: parsed.data.length,
        validRows: validCount,
        invalidRows: invalidCount,
        headers,
      },
      preview: rowsPreview,
    };
  }

  /**
   * Confirm import of validated products
   */
  async confirmCsvImport(
    tenantId: string,
    productsToImport: Array<{
      name: string;
      genericName?: string;
      category?: string;
      unit?: string;
      unitPrice: number;
      costPrice?: number;
      barcode?: string;
      initialStockQuantity?: number;
      batchNumber?: string;
      expiryDate?: string;
      manufacturer?: string;
      vendorName?: string;
      rackNumber?: string;
      lowStockThreshold?: number;
      strength?: string;
      dosageForm?: string;
      isControlledSubstance?: boolean;
      prescriptionRequired?: boolean;
      isPriority?: boolean;
    }>,
    targetStoreId?: string,
  ) {
    if (!productsToImport || productsToImport.length === 0) {
      throw new BadRequestException('No items provided for import confirmation');
    }

    // Validate all expiry dates & numeric invariants before committing any chunk
    const now = new Date();
    for (let i = 0; i < productsToImport.length; i++) {
      const item = productsToImport[i];
      if (!item.name?.trim()) {
        throw new BadRequestException(`Row ${i + 1}: Product name is required`);
      }
      if (
        item.initialStockQuantity !== undefined &&
        (!Number.isInteger(item.initialStockQuantity) ||
          item.initialStockQuantity < 0 ||
          item.initialStockQuantity > PG_INT_MAX)
      ) {
        throw new BadRequestException(
          `Row ${i + 1} ("${item.name.trim()}"): Initial stock quantity must be a non-negative integer up to ${PG_INT_MAX}`,
        );
      }
      if (
        item.lowStockThreshold !== undefined &&
        (!Number.isInteger(item.lowStockThreshold) ||
          item.lowStockThreshold < 0 ||
          item.lowStockThreshold > PG_INT_MAX)
      ) {
        throw new BadRequestException(
          `Row ${i + 1} ("${item.name.trim()}"): Low stock threshold must be a non-negative integer up to ${PG_INT_MAX}`,
        );
      }
      if (item.initialStockQuantity && item.initialStockQuantity > 0 && item.expiryDate) {
        const expiryCheck = this.isExpiryDateBeforeToday(item.expiryDate, now);
        if (!expiryCheck.isValid || expiryCheck.isPast) {
          throw new BadRequestException(
            `Row ${i + 1} ("${item.name.trim()}"): Expiry date must be a valid today-or-future date for opening stock`,
          );
        }
      }
    }

    let resolvedActiveStoreId: string | null = null;
    const chunkSize = 100;
    const createdProducts: any[] = [];
    let importError: any = null;

    try {
      for (let i = 0; i < productsToImport.length; i += chunkSize) {
        const chunk = productsToImport.slice(i, i + chunkSize);
        const chunkHasStock = chunk.some(
          (item) => item.initialStockQuantity !== undefined && item.initialStockQuantity > 0,
        );

        const chunkResults = await this.prisma.$transaction(
          async (tx) => {
            if (chunkHasStock && !resolvedActiveStoreId) {
              let store = targetStoreId
                ? await tx.store.findFirst({
                    where: { id: targetStoreId, tenantId, isActive: true },
                  })
                : await tx.store.findFirst({
                    where: { tenantId, isActive: true },
                    orderBy: { createdAt: 'asc' },
                  });
              if (targetStoreId && !store) {
                throw new BadRequestException(
                  `Active store with ID "${targetStoreId}" not found for this workspace`,
                );
              }
              if (!store) {
                store = await tx.store.create({
                  data: { tenantId, name: 'Main Pharmacy Store' },
                });
              }
              resolvedActiveStoreId = store.id;
            }

            const productDataRows = chunk.map((item) => {
              const cleanBarcode = item.barcode?.trim() || null;
              const attributesJson = {
                isPriority: item.isPriority ?? true,
                ...(item.manufacturer
                  ? { manufacturer: item.manufacturer.trim(), vendorName: item.manufacturer.trim() }
                  : {}),
                ...(item.vendorName ? { vendorName: item.vendorName.trim() } : {}),
                ...(item.rackNumber ? { rackNumber: item.rackNumber.trim() } : {}),
                ...(item.strength ? { strength: item.strength.trim() } : {}),
                ...(item.dosageForm ? { dosageForm: item.dosageForm.trim() } : {}),
                ...(item.prescriptionRequired !== undefined
                  ? { prescriptionRequired: item.prescriptionRequired }
                  : {}),
              };

              return {
                id: randomUUID(),
                tenantId,
                name: item.name.trim(),
                genericName: item.genericName?.trim() || null,
                category: item.category?.trim() || 'GENERAL_ITEM',
                unit: item.unit?.trim() || 'PACK',
                barcode: cleanBarcode,
                isControlledSubstance: item.isControlledSubstance ?? false,
                isActive: true,
                lowStockThreshold: item.lowStockThreshold ?? 10,
                attributes: attributesJson as Prisma.InputJsonValue,
              };
            });

            await tx.product.createMany({
              data: productDataRows,
            });

            if (chunkHasStock && resolvedActiveStoreId) {
              const batchDataRows: Array<{
                tenantId: string;
                storeId: string;
                productId: string;
                batchNumber: string;
                expiryDate: Date;
                costPrice: Prisma.Decimal;
                sellPrice: Prisma.Decimal;
                quantityReceived: number;
                quantityRemaining: number;
              }> = [];

              chunk.forEach((item, idx) => {
                if (item.initialStockQuantity && item.initialStockQuantity > 0) {
                  const createdProductId = productDataRows[idx].id;
                  const costPrice = item.costPrice ?? item.unitPrice * 0.8;
                  const expiry = item.expiryDate
                    ? new Date(item.expiryDate)
                    : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

                  batchDataRows.push({
                    tenantId,
                    storeId: resolvedActiveStoreId!,
                    productId: createdProductId,
                    batchNumber:
                      item.batchNumber?.trim() ||
                      `IMP-${Date.now().toString().slice(-6)}-${idx}-${Math.floor(Math.random() * 1000)}`,
                    expiryDate: expiry,
                    costPrice: new Prisma.Decimal(costPrice),
                    sellPrice: new Prisma.Decimal(item.unitPrice),
                    quantityReceived: item.initialStockQuantity,
                    quantityRemaining: item.initialStockQuantity,
                  });
                }
              });

              if (batchDataRows.length > 0) {
                await tx.batch.createMany({ data: batchDataRows });
              }
            }

            return tx.product.findMany({
              where: { tenantId, id: { in: productDataRows.map((p) => p.id) } },
            });
          },
          { timeout: 30000 },
        );

        createdProducts.push(...chunkResults);
      }
    } catch (err) {
      importError = err;
    } finally {
      if (createdProducts.length > 0) {
        try {
          await this.searchService.indexProducts(createdProducts);
        } catch (searchErr) {
          console.error(`Failed to index imported products into search: ${searchErr}`);
        }
        await this.cache.invalidateStoreInventory(tenantId);
      }
    }

    if (importError) {
      if (createdProducts.length > 0) {
        throw new BadRequestException(
          `Bulk import partially failed: ${createdProducts.length} items imported before error: ${importError.message || importError}`,
        );
      }
      throw importError;
    }

    return {
      success: true,
      message: `Successfully imported ${createdProducts.length} products into inventory`,
      importedCount: createdProducts.length,
    };
  }
}
