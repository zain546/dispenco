import { Injectable, BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { InventoryService } from '../inventory/inventory.service';
import { RedisCacheService } from '../cache/redis-cache.service';
import { CreateSaleDto } from './dtos/create-sale.dto';
import { CreateReturnDto } from './dtos/create-return.dto';
import { QueryReturnsDto } from './dtos/query-returns.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { Prisma, DiscountType, PaymentMethod, PaymentStatus, SaleStatus } from '@prisma/client';
import {
  getPackSizeFromAttributes,
  addLooseUnitsToBatch,
} from '../../common/utils/stock-units.util';

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService,
    private readonly notificationsService: NotificationsService,
    private readonly cache: RedisCacheService,
  ) {}

  private formatSaleReceiptResponse(
    sale: {
      id: string;
      receiptNumber: string | null;
      totalAmount: any;
      discountAmount: any;
      taxAmount: any;
      status: SaleStatus;
      createdAt: Date;
      doctorName: string | null;
      customer?: { id: string; name: string; phone: string | null } | null;
      user?: { id: string; name: string | null; email: string | null } | null;
      saleItems: Array<{
        id: string;
        productId: string;
        quantity: number;
        unitPrice: any;
        discount: any;
        taxRate?: any;
        taxApplied: any;
        product: { name: string; unit: string; taxCode?: string | null };
        batch: { batchNumber: string; expiryDate?: Date | null };
      }>;
    },
    opts: {
      message: string;
      paymentMethod: PaymentMethod;
      walkInCustomerName?: string | null;
      walkInCustomerPhone?: string | null;
      subtotal?: number;
    },
  ) {
    const walkInName = opts.walkInCustomerName?.trim() || null;
    const walkInPhone = opts.walkInCustomerPhone?.trim() || null;
    const computedSubtotal =
      opts.subtotal ??
      sale.saleItems.reduce(
        (sum, si) => sum + Number(si.unitPrice) * si.quantity,
        0,
      );

    return {
      success: true,
      message: opts.message,
      sale: {
        id: sale.id,
        receiptNumber: sale.receiptNumber,
        totalAmount: Number(sale.totalAmount),
        discountAmount: Number(sale.discountAmount),
        taxAmount: Number(sale.taxAmount),
        subtotal: computedSubtotal,
        status: sale.status,
        createdAt: sale.createdAt.toISOString(),
        customerName: sale.customer?.name || walkInName || null,
        customer: sale.customer
          ? { id: sale.customer.id, name: sale.customer.name, phone: sale.customer.phone }
          : walkInName
            ? { id: 'walkin', name: walkInName, phone: walkInPhone }
            : null,
        doctorName: sale.doctorName || 'Self',
        paymentMethod: opts.paymentMethod,
        itemsCount: sale.saleItems.length,
        cashierName: sale.user?.name || 'Staff',
        user: sale.user ? { id: sale.user.id, name: sale.user.name, email: sale.user.email } : undefined,
        items: sale.saleItems.map((si) => ({
          id: si.id,
          productId: si.productId,
          productName: si.product.name,
          unit: si.product.unit,
          batchNumber: si.batch.batchNumber,
          ...(si.batch.expiryDate ? { expiryDate: si.batch.expiryDate.toISOString() } : {}),
          quantity: si.quantity,
          unitPrice: Number(si.unitPrice),
          discount: Number(si.discount),
          discountAmount: Number(si.discount),
          taxRate: si.taxRate !== undefined && si.taxRate !== null ? Number(si.taxRate) : undefined,
          taxCode: si.product.taxCode ?? null,
          taxApplied: Number(si.taxApplied),
          taxAmount: Number(si.taxApplied),
          lineTotal: Number(si.unitPrice) * si.quantity - Number(si.discount) + Number(si.taxApplied),
        })),
      },
    };
  }

  async createSale(tenantId: string, userId: string, dto: CreateSaleDto) {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Sale cart must contain at least one medicine item');
    }

    const paymentMethod = dto.paymentMethod || PaymentMethod.CASH;
    const isOnCredit = paymentMethod === PaymentMethod.CREDIT;

    // Strict Khata check: Credit transactions require an explicitly selected registered customer ID
    if (isOnCredit && !dto.customerId) {
      throw new BadRequestException('Customer account required for Khata credit sale.');
    }

    // Idempotency check: if clientTxId was already processed within last 24h, return cached result immediately
    if (dto.clientTxId) {
      const idempotencyKey = `idempotency:sale:${tenantId}:${dto.clientTxId}`;
      const cachedResult = await this.cache.get<any>(idempotencyKey);
      if (cachedResult) {
        return cachedResult;
      }
    }

    // Determine target store
    let targetStoreId = dto.storeId;
    let targetStoreTaxRate = 0;
    if (targetStoreId) {
      const storeExists = await this.prisma.store.findFirst({
        where: { id: targetStoreId, tenantId, isActive: true },
      });
      if (!storeExists) {
        throw new NotFoundException(`Active store with ID "${targetStoreId}" not found for this tenant`);
      }
      targetStoreTaxRate = Number(storeExists.taxRate ?? 0);
    } else {
      const defaultStore = await this.prisma.store.findFirst({
        where: { tenantId, isActive: true },
        orderBy: { createdAt: 'asc' },
      });
      if (!defaultStore) {
        throw new NotFoundException('No active store found for this tenant');
      }
      targetStoreId = defaultStore.id;
      targetStoreTaxRate = Number(defaultStore.taxRate ?? 0);
    }

    let customerCreated = false;
    let replayedFromDb = false;

    // Execute atomic transaction
    const result = await this.prisma.$transaction(async (tx) => {
      // 0. Durable DB Idempotency check: if clientTxId was already committed, recover and return recorded sale
      if (dto.clientTxId) {
        const existingPayment = await tx.payment.findFirst({
          where: {
            tenantId,
            gatewayRef: dto.clientTxId,
            status: PaymentStatus.COMPLETED,
          },
          include: {
            sale: {
              include: {
                saleItems: {
                  include: {
                    product: true,
                    batch: true,
                  },
                },
                customer: true,
                store: true,
                payments: {
                  select: { method: true },
                  orderBy: { createdAt: 'desc' },
                  take: 1,
                },
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                  },
                },
              },
            },
          },
        });

        if (existingPayment?.sale) {
          replayedFromDb = true;
          const s = existingPayment.sale;
          const replayPaymentMethod =
            existingPayment.method ||
            s.payments?.[0]?.method ||
            dto.paymentMethod ||
            PaymentMethod.CASH;

          return this.formatSaleReceiptResponse(s, {
            message: `Sale already processed (recovered from transaction record). Receipt: ${s.receiptNumber}`,
            paymentMethod: replayPaymentMethod,
            walkInCustomerName: dto.customerName,
            walkInCustomerPhone: dto.customerPhone,
          });
        }
      }

      // 1. Customer linkage: verify explicit customerId belongs to tenant or resolve/create by phone
      let customerId = dto.customerId;
      if (customerId) {
        const selectedCustomer = await tx.customer.findFirst({
          where: { id: customerId, tenantId },
        });
        if (!selectedCustomer) {
          throw new NotFoundException(`Customer with ID "${customerId}" not found`);
        }
      } else if (dto.customerPhone?.trim()) {
        const cleanPhone = dto.customerPhone.trim();
        const existingCustomer = await tx.customer.findFirst({
          where: { tenantId, phone: cleanPhone },
        });

        if (existingCustomer) {
          customerId = existingCustomer.id;
        } else if (dto.customerName?.trim()) {
          const newCust = await tx.customer.create({
            data: {
              tenantId,
              name: dto.customerName.trim(),
              phone: cleanPhone,
            },
          });
          customerId = newCust.id;
          customerCreated = true;
        }
      }

      // 2. Generate unique human-readable Receipt Number per tenant atomically
      const { formatted: receiptNumber } = await this.prisma.nextSequence(tenantId, 'RECEIPT', undefined, tx);

      let runningSubtotal = 0;
      let runningTaxTotal = 0;
      let runningDiscountTotal = 0;

      interface PreparedSaleItem {
        productId: string;
        batchId: string;
        quantity: number;
        unitType: string;
        stockDeducted: number;
        looseUnitsDeducted: number;
        unitPrice: Prisma.Decimal;
        discount: Prisma.Decimal;
        discountType: DiscountType;
        taxRate: Prisma.Decimal;
        taxApplied: Prisma.Decimal;
      }

      const preparedSaleItems: PreparedSaleItem[] = [];

      // Pre-fetch all cart products in a single bulk query (replaces sequential per-item queries)
      const cartProductIds = Array.from(new Set(dto.items.map((i) => i.productId))).sort();
      if (cartProductIds.length > 0 && typeof (tx as any).$queryRawUnsafe === 'function') {
        await tx.$queryRawUnsafe(
          `SELECT "id" FROM "Product" WHERE "id" = ANY($1::text[]) AND "tenantId" = $2 ORDER BY "id" ASC FOR NO KEY UPDATE`,
          cartProductIds,
          tenantId,
        );
      }
      const productsList = await tx.product.findMany({
        where: { id: { in: cartProductIds }, tenantId },
      });
      const productMap = new Map(productsList.map((p) => [p.id, p]));

      // Pre-fetch all tenant tax rates in a single bulk query
      const taxRatesList = await tx.taxRate.findMany({
        where: { tenantId },
      });
      const taxRateMap = new Map(
        taxRatesList.map((tr) => [tr.code.toUpperCase().trim(), Number(tr.ratePercent)]),
      );
      const tenantDefaultTaxRate = taxRatesList.find((tr) => tr.isDefault);

      // Pre-fetch all available batches for cart products in this store (eliminates N+1 DB queries in FEFO allocation)
      const allBatches = tx.batch?.findMany
        ? await tx.batch.findMany({
            where: {
              tenantId,
              productId: { in: cartProductIds },
              storeId: targetStoreId,
              OR: [{ quantityRemaining: { gt: 0 } }, { looseUnitsRemaining: { gt: 0 } }],
              expiryDate: { gt: new Date() },
            },
            orderBy: { expiryDate: 'asc' },
          })
        : undefined;

      // 3. Process each item in cart via FEFO batch allocation
      for (const item of dto.items) {
        const product = productMap.get(item.productId);

        if (!product) {
          throw new NotFoundException(`Medicine product with ID "${item.productId}" not found`);
        }

        if (product.isControlledSubstance) {
          const doc = (dto.doctorName || '').trim();
          const withoutPrefix = doc.replace(/^(dr\.?|doctor)\s*/i, '').trim();
          if (!doc || doc.toLowerCase() === 'self' || withoutPrefix.length < 2) {
            throw new BadRequestException(
              `Prescribing doctor name required for controlled medicine "${product.name}".`,
            );
          }
        }

        // Determine effective tax rate percent (preserve explicit 0 override from POS)
        let effectiveTaxRatePercent = item.taxRatePercent;
        if (effectiveTaxRatePercent === undefined || effectiveTaxRatePercent === null) {
          effectiveTaxRatePercent = 0;
          if (product.taxCode) {
            const cleanCode = product.taxCode.toUpperCase().trim();
            const rateFromDb = taxRateMap.get(cleanCode);

            if (rateFromDb !== undefined) {
              effectiveTaxRatePercent = rateFromDb;
            } else {
              switch (cleanCode) {
                case 'EXEMPT':
                case 'ZERO':
                  effectiveTaxRatePercent = 0;
                  break;
                case 'REDUCED_5':
                case 'REDUCED':
                  effectiveTaxRatePercent = 5;
                  break;
                case 'STANDARD':
                case 'GST_18':
                case 'GST18':
                case 'DEFAULT':
                  effectiveTaxRatePercent = 18;
                  break;
                default:
                  effectiveTaxRatePercent = 0;
              }
            }
          } else if (targetStoreTaxRate > 0) {
            effectiveTaxRatePercent = targetStoreTaxRate;
          } else if (tenantDefaultTaxRate) {
            effectiveTaxRatePercent = Number(tenantDefaultTaxRate.ratePercent ?? 0);
          }
        }

        if (item.unitPrice !== undefined && item.unitPrice <= 0) {
          throw new BadRequestException(
            `Unit price for "${product.name}" must be greater than 0. Use discount for free items.`,
          );
        }

        const packSize = getPackSizeFromAttributes(product.attributes);
        const isSingleUnit = item.unitType === 'UNIT';
        const stockQuantityToDeduct = Math.max(1, Math.ceil(item.quantity));

        // FEFO batch allocation using current transaction client (with pre-loaded product and batches to eliminate N+1)
        const fefoResult = await this.inventoryService.selectBatchesForSale(
          tenantId,
          item.productId,
          stockQuantityToDeduct,
          targetStoreId,
          false,
          tx,
          product,
          allBatches,
          isSingleUnit ? 'UNIT' : 'PACK',
          packSize,
        );

        let remainingItemQuantity = item.quantity;

        // Deduct from selected FEFO batches
        for (const alloc of fefoResult.allocations) {
          const allocAny = alloc as typeof alloc & {
            looseUnitsDeducted?: number;
            looseUnitsRemainingBefore?: number;
            looseUnitsRemainingAfter?: number;
            unitsAllocated?: number;
          };

          const hasLooseMutation =
            allocAny.looseUnitsRemainingAfter !== undefined &&
            allocAny.looseUnitsRemainingBefore !== undefined &&
            allocAny.looseUnitsRemainingAfter !== allocAny.looseUnitsRemainingBefore;

          // Atomically update batch sealed & loose stock with concurrency guard
          const updateResult = hasLooseMutation
            ? await tx.batch.updateMany({
                where: {
                  id: alloc.batchId,
                  tenantId,
                  storeId: targetStoreId,
                  quantityRemaining: alloc.quantityRemainingBefore,
                  looseUnitsRemaining: allocAny.looseUnitsRemainingBefore,
                },
                data: {
                  quantityRemaining: alloc.quantityRemainingAfter,
                  looseUnitsRemaining: allocAny.looseUnitsRemainingAfter,
                },
              })
            : await tx.batch.updateMany({
                where: {
                  id: alloc.batchId,
                  tenantId,
                  storeId: targetStoreId,
                  quantityRemaining: { gte: alloc.quantityToDeduct },
                },
                data: {
                  quantityRemaining: {
                    decrement: alloc.quantityToDeduct,
                  },
                },
              });

          if (updateResult.count === 0) {
            throw new ConflictException(
              `Insufficient stock for batch #${alloc.batchNumber} or concurrent checkout occurred. Please refresh cart.`,
            );
          }

          // Determine item price (provided unitPrice or batch sell price converted for unit)
          const defaultBasePrice = isSingleUnit && packSize > 1 ? alloc.sellPrice / packSize : alloc.sellPrice;
          const unitPrice = item.unitPrice !== undefined ? item.unitPrice : defaultBasePrice;

          const isLastAllocation = alloc === fefoResult.allocations[fefoResult.allocations.length - 1];
          const allocQuantity = isSingleUnit
            ? (isLastAllocation
                ? remainingItemQuantity
                : (allocAny.unitsAllocated ?? Math.min(remainingItemQuantity, alloc.quantityToDeduct * packSize)))
            : (isLastAllocation ? remainingItemQuantity : alloc.quantityToDeduct);
          remainingItemQuantity = Math.max(0, remainingItemQuantity - allocQuantity);

          const itemSubtotal = unitPrice * allocQuantity;

          // Item-level discount calculation (clamped to 100% or line subtotal)
          let itemDiscount = 0;
          if (item.discount && item.discount > 0) {
            if (item.discountType === DiscountType.PERCENT) {
              const clampedPercent = Math.min(100, Math.max(0, item.discount));
              itemDiscount = (itemSubtotal * clampedPercent) / 100;
            } else {
              // Flat discount split proportionally across allocations
              itemDiscount = Math.min(itemSubtotal, (item.discount / item.quantity) * allocQuantity);
            }
          }

          // Item-level tax calculation
          let itemTax = 0;
          if (effectiveTaxRatePercent > 0) {
            const taxableAmount = Math.max(0, itemSubtotal - itemDiscount);
            itemTax = (taxableAmount * effectiveTaxRatePercent) / 100;
          }

          runningSubtotal += itemSubtotal;
          runningDiscountTotal += itemDiscount;
          runningTaxTotal += itemTax;

          preparedSaleItems.push({
            productId: item.productId,
            batchId: alloc.batchId,
            quantity: allocQuantity,
            unitType: item.unitType || 'PACK',
            stockDeducted: alloc.quantityToDeduct,
            looseUnitsDeducted: allocAny.looseUnitsDeducted ?? 0,
            unitPrice: new Prisma.Decimal(unitPrice),
            discount: new Prisma.Decimal(itemDiscount),
            discountType: item.discountType || DiscountType.FLAT,
            taxRate: new Prisma.Decimal(effectiveTaxRatePercent),
            taxApplied: new Prisma.Decimal(itemTax),
          });
        }
      }

      // Overall Sale level discount (strictly calculated against net remaining subtotal)
      let overallDiscAmount = 0;
      const remainingSubtotal = Math.max(0, runningSubtotal - runningDiscountTotal);

      if (dto.overallDiscount && dto.overallDiscount > 0 && remainingSubtotal > 0) {
        if (dto.overallDiscountType === DiscountType.PERCENT) {
          const clampedPercent = Math.min(100, Math.max(0, dto.overallDiscount));
          overallDiscAmount = (remainingSubtotal * clampedPercent) / 100;
        } else {
          overallDiscAmount = Math.min(remainingSubtotal, dto.overallDiscount);
        }
        runningDiscountTotal += overallDiscAmount;
      }

      // Proportionally adjust tax when overall discount is applied
      if (runningTaxTotal > 0 && remainingSubtotal > 0 && overallDiscAmount > 0) {
        const taxAdjustmentRatio = Math.max(0, 1 - overallDiscAmount / remainingSubtotal);
        let adjustedTotal = 0;

        // Scale taxApplied in preparedSaleItems proportionally
        preparedSaleItems.forEach((si) => {
          const adjustedItemTax = Math.round(Number(si.taxApplied) * taxAdjustmentRatio * 100) / 100;
          si.taxApplied = new Prisma.Decimal(adjustedItemTax);
          adjustedTotal += adjustedItemTax;
        });

        // Set runningTaxTotal exactly to the sum of the rounded item taxes to ensure 100% reconciliation
        runningTaxTotal = Math.round(adjustedTotal * 100) / 100;
      }

      const totalAmount = Math.max(0, runningSubtotal - runningDiscountTotal + runningTaxTotal);

      const paymentMethod = dto.paymentMethod || PaymentMethod.CASH;
      const isOnCredit = paymentMethod === PaymentMethod.CREDIT;

      if (isOnCredit && !customerId) {
        throw new BadRequestException('Customer account required for Khata credit sale.');
      }

      // 4. Create Sale Record
      const sale = await tx.sale.create({
        data: {
          tenantId,
          storeId: targetStoreId,
          userId,
          customerId,
          doctorName: dto.doctorName?.trim() || 'Self',
          receiptNumber,
          totalAmount: new Prisma.Decimal(totalAmount),
          discountAmount: new Prisma.Decimal(runningDiscountTotal),
          taxAmount: new Prisma.Decimal(runningTaxTotal),
          status: isOnCredit ? SaleStatus.ON_CREDIT : SaleStatus.COMPLETED,
          saleItems: {
            create: preparedSaleItems,
          },
        },
        include: {
          saleItems: {
            include: {
              product: true,
              batch: true,
            },
          },
          customer: true,
          store: true,
          user: {
            select: { id: true, name: true, email: true },
          },
        },
      });

      // 5. Update Customer Khata balance if sale is on credit
      if (isOnCredit && customerId) {
        const custUpdate = await tx.customer.updateMany({
          where: { id: customerId, tenantId },
          data: {
            creditBalance: {
              increment: new Prisma.Decimal(totalAmount),
            },
          },
        });
        if (custUpdate.count === 0) {
          throw new NotFoundException(`Customer with ID "${customerId}" not found`);
        }
      }

      // 6. Create Payment Record if payment method provided
      await tx.payment.create({
        data: {
          tenantId,
          saleId: sale.id,
          customerId,
          amount: new Prisma.Decimal(totalAmount),
          method: paymentMethod,
          gatewayRef: dto.clientTxId || null,
          status: PaymentStatus.COMPLETED,
        },
      });

      // 7. Record durable transaction audit log with customer snapshot
      await tx.auditLog.create({
        data: {
          tenantId,
          userId,
          action: 'SALE_CREATE',
          entityType: 'Sale',
          entityId: sale.id,
          metadata: {
            customerName: dto.customerName?.trim() || null,
            customerPhone: dto.customerPhone?.trim() || null,
            clientTxId: dto.clientTxId || null,
          },
        },
      });

      return this.formatSaleReceiptResponse(sale, {
        message: `Sale completed successfully. Receipt: ${receiptNumber}`,
        paymentMethod,
        walkInCustomerName: dto.customerName,
        walkInCustomerPhone: dto.customerPhone,
        subtotal: Number(runningSubtotal),
      });
    });

    if (!replayedFromDb) {
      await this.cache.invalidateStoreInventory(tenantId, targetStoreId);
      if (isOnCredit || dto.customerId || customerCreated) {
        await this.cache.del(`customers:summary:${tenantId}`);
      }
    }

    // Cache idempotent response for 24 hours to prevent duplicate sale creation on network retry
    if (dto.clientTxId) {
      const idempotencyKey = `idempotency:sale:${tenantId}:${dto.clientTxId}`;
      await this.cache.set(idempotencyKey, result, 86400);
    }

    return result;
  }

  async getSaleById(tenantId: string, saleId: string) {
    const sale = await this.prisma.sale.findFirst({
      where: {
        tenantId,
        OR: [{ id: saleId }, { receiptNumber: saleId }],
      },
      include: {
        saleItems: {
          include: {
            product: true,
            batch: true,
            returnItems: true,
          },
        },
        customer: true,
        store: true,
        tenant: {
          select: { id: true, name: true, logoUrl: true },
        },
        user: {
          select: { id: true, name: true, email: true },
        },
        payments: true,
        returns: {
          include: {
            returnItems: {
              include: {
                saleItem: {
                  include: {
                    product: { select: { id: true, name: true, barcode: true, genericName: true, attributes: true } },
                  },
                },
              },
            },
            processedByUser: {
              select: { id: true, name: true, email: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!sale) {
      throw new NotFoundException(`Sale with ID/Receipt "${saleId}" not found`);
    }

    let walkInCustomer: { name: string; phone?: string } | null = null;
    if (!sale.customer) {
      const audit = await this.prisma.auditLog.findFirst({
        where: { tenantId, entityType: 'Sale', entityId: sale.id, action: 'SALE_CREATE' },
        select: { metadata: true },
      });
      const meta = audit?.metadata as Record<string, unknown> | null;
      if (meta?.customerName && typeof meta.customerName === 'string') {
        walkInCustomer = {
          name: meta.customerName,
          phone: typeof meta.customerPhone === 'string' ? meta.customerPhone : undefined,
        };
      }
    }

    const totalRefunded = sale.returns
      ? sale.returns.reduce((sum, r) => sum + Number(r.refundAmount || 0), 0)
      : 0;
    const rawTotal = Number(sale.totalAmount);
    const netAmount = Math.max(0, Number((rawTotal - totalRefunded).toFixed(2)));
    const totalSoldQty = sale.saleItems.reduce((sum, si) => sum + (si.quantity || 0), 0);
    const totalReturnedQty = sale.saleItems.reduce(
      (sum, si) => sum + si.returnItems.reduce((acc, ri) => acc + (ri.quantity || 0), 0),
      0,
    );
    const hasReturns = Boolean(sale.returns.length > 0 || totalReturnedQty > 0);
    const isFullyReturned =
      totalSoldQty > 0 &&
      sale.saleItems.every(
        (si) => si.returnItems.reduce((acc, ri) => acc + (ri.quantity || 0), 0) >= si.quantity,
      );
    const isPartiallyReturned =
      hasReturns && !isFullyReturned && (totalReturnedQty > 0 || totalRefunded > 0);

    let computedStatus: string = sale.status;
    if (sale.status !== 'VOIDED') {
      if (isFullyReturned) {
        computedStatus = 'RETURNED';
      } else if (isPartiallyReturned) {
        computedStatus = 'PARTIAL_RETURN';
      }
    }

    return {
      success: true,
      sale: {
        id: sale.id,
        receiptNumber: sale.receiptNumber,
        totalAmount: rawTotal,
        discountAmount: Number(sale.discountAmount),
        taxAmount: Number(sale.taxAmount),
        totalRefunded,
        netAmount,
        isFullyReturned,
        isPartiallyReturned,
        status: computedStatus,
        doctorName: sale.doctorName || 'Self',
        createdAt: sale.createdAt.toISOString(),
        customer: sale.customer
          ? {
              id: sale.customer.id,
              name: sale.customer.name,
              phone: sale.customer.phone,
              address: sale.customer.address,
              creditBalance: Number(sale.customer.creditBalance),
            }
          : walkInCustomer
            ? {
                id: null,
                name: walkInCustomer.name,
                phone: walkInCustomer.phone || null,
                address: null,
                creditBalance: 0,
              }
            : null,
        user: sale.user,
        cashierName: sale.user?.name || 'Staff',
        store: {
          id: sale.store.id,
          name: sale.store.name,
          address: sale.store.address,
          currency: sale.store.currency,
          taxRate: Number(sale.store.taxRate),
          receiptFooter: sale.store.receiptFooter,
          logoUrl: sale.store.logoUrl || sale.tenant?.logoUrl || null,
          tenantName: sale.tenant?.name || sale.store.name,
        },
        payment: sale.payments[0]
          ? {
              method: sale.payments[0].method,
              amount: Number(sale.payments[0].amount),
              status: sale.payments[0].status,
            }
          : null,
        returns: sale.returns.map((ret) => ({
          id: ret.id,
          returnNumber: ret.returnNumber,
          reason: ret.reason,
          notes: ret.notes,
          refundAmount: Number(ret.refundAmount),
          refundMethod: ret.refundMethod,
          createdAt: ret.createdAt.toISOString(),
          processedBy: ret.processedByUser?.name || 'Staff',
          itemsCount: ret.returnItems.length,
        })),
        items: sale.saleItems.map((si) => {
          const returnedQuantity = si.returnItems.reduce((acc, ri) => acc + ri.quantity, 0);
          const maxReturnable = Math.max(0, si.quantity - returnedQuantity);
          return {
            id: si.id,
            productId: si.productId,
            productName: si.product.name,
            genericName: si.product.genericName || null,
            barcode: si.product.barcode || null,
            category: si.product.category,
            unit: si.product.unit,
            batchNumber: si.batch.batchNumber,
            expiryDate: si.batch.expiryDate.toISOString(),
            quantity: si.quantity,
            returnedQuantity,
            maxReturnable,
            unitPrice: Number(si.unitPrice),
            discount: Number(si.discount),
            discountType: si.discountType,
            taxRate: Number(si.taxRate),
            taxApplied: Number(si.taxApplied),
            lineTotal: Number(si.unitPrice) * si.quantity - Number(si.discount) + Number(si.taxApplied),
          };
        }),
      },
    };
  }

  async getRecentSales(tenantId: string, limit: number = 20, storeId?: string) {
    const effectiveStoreId = storeId && storeId !== 'all' ? storeId : undefined;
    if (effectiveStoreId) {
      const store = await this.prisma.store.findFirst({
        where: { id: effectiveStoreId, tenantId, isActive: true },
      });
      if (!store) {
        throw new NotFoundException(`Active store with ID "${effectiveStoreId}" not found for this tenant`);
      }
    }

    const sales = await this.prisma.sale.findMany({
      where: {
        tenantId,
        ...(effectiveStoreId ? { storeId: effectiveStoreId } : {}),
      },
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        customer: true,
        user: { select: { name: true } },
        saleItems: {
          select: {
            id: true,
            quantity: true,
            product: { select: { name: true } },
            returnItems: {
              select: {
                quantity: true,
              },
            },
          },
        },
        payments: { select: { method: true } },
        returns: {
          select: {
            id: true,
            returnNumber: true,
            refundAmount: true,
          },
        },
      },
    });

    const salesWithoutCustomer = sales.filter((s) => !s.customer).map((s) => s.id);
    const auditNameMap = new Map<string, string>();
    if (salesWithoutCustomer.length > 0) {
      const audits = await this.prisma.auditLog.findMany({
        where: {
          tenantId,
          entityType: 'Sale',
          entityId: { in: salesWithoutCustomer },
          action: 'SALE_CREATE',
        },
        select: { entityId: true, metadata: true },
      });
      for (const a of audits) {
        const meta = a.metadata as Record<string, unknown> | null;
        if (meta?.customerName && typeof meta.customerName === 'string') {
          auditNameMap.set(a.entityId, meta.customerName);
        }
      }
    }

    return {
      success: true,
      data: sales.map((s) => {
        const totalRefunded = s.returns ? s.returns.reduce((sum, r) => sum + Number(r.refundAmount || 0), 0) : 0;
        const rawTotal = Number(s.totalAmount);
        const totalSoldQty = s.saleItems.reduce((sum, si) => sum + (si.quantity || 0), 0);
        const totalReturnedQty = s.saleItems.reduce(
          (sum, si) => sum + (si.returnItems ? si.returnItems.reduce((acc, ri) => acc + (ri.quantity || 0), 0) : 0),
          0,
        );
        const hasReturns = Boolean((s.returns && s.returns.length > 0) || totalReturnedQty > 0);
        const isFullyReturned =
          totalSoldQty > 0 &&
          s.saleItems.every((si) => {
            const returned = si.returnItems ? si.returnItems.reduce((acc, ri) => acc + (ri.quantity || 0), 0) : 0;
            return returned >= si.quantity;
          });
        const isPartiallyReturned = hasReturns && !isFullyReturned && (totalReturnedQty > 0 || totalRefunded > 0);

        let computedStatus: string = s.status;
        if (s.status !== 'VOIDED') {
          if (isFullyReturned) {
            computedStatus = 'RETURNED';
          } else if (isPartiallyReturned) {
            computedStatus = 'PARTIAL_RETURN';
          }
        }

        return {
          id: s.id,
          receiptNumber: s.receiptNumber,
          doctorName: s.doctorName || 'Self',
          totalAmount: rawTotal,
          status: computedStatus,
          createdAt: s.createdAt.toISOString(),
          customerName: s.customer?.name || auditNameMap.get(s.id) || 'Walk-in Customer',
          cashierName: s.user?.name || 'Staff',
          itemsCount: s.saleItems.length,
          items: s.saleItems.map((si) => ({
            productName: si.product?.name || 'Item',
            quantity: si.quantity,
          })),
          paymentMethod: s.payments[0]?.method || 'CASH',
          totalRefunded,
          isFullyReturned,
          isPartiallyReturned,
          returnsCount: s.returns?.length || 0,
        };
      }),
    };
  }

  async voidSale(tenantId: string, userId: string, saleId: string, reason?: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      if (typeof (tx as any).$queryRawUnsafe === 'function') {
        await tx.$queryRawUnsafe(
          `SELECT "id" FROM "Sale" WHERE "id" = $1 AND "tenantId" = $2 FOR UPDATE`,
          saleId,
          tenantId,
        );
      }

      const sale = await tx.sale.findFirst({
        where: { id: saleId, tenantId },
        include: {
          saleItems: {
            include: {
              product: { select: { attributes: true } },
            },
          },
          returns: { select: { id: true, returnNumber: true } },
          payments: { select: { gatewayRef: true } },
        },
      });

      if (!sale) {
        throw new NotFoundException(`Sale with ID "${saleId}" not found`);
      }

      if (sale.returns && sale.returns.length > 0) {
        throw new BadRequestException(
          `Cannot void sale #${sale.receiptNumber} because it already has processed returns (${sale.returns.map((r) => r.returnNumber).join(', ')}). Process a return for any remaining items instead.`,
        );
      }

      // Atomically claim the sale void before restoring stock.
      // Under default READ COMMITTED isolation, if two concurrent void requests arrive,
      // only one updateMany can update a row; the second gets count === 0 and aborts,
      // preventing duplicate batch stock restoration.
      const claimResult = await tx.sale.updateMany({
        where: {
          id: sale.id,
          tenantId,
          status: { not: SaleStatus.VOIDED },
        },
        data: {
          status: SaleStatus.VOIDED,
        },
      });

      if (claimResult.count === 0) {
        throw new BadRequestException(`Sale #${sale.receiptNumber || saleId} is already voided`);
      }

      // Restore quantityRemaining (and looseUnitsRemaining when sold in loose units) per batch
      for (const item of sale.saleItems) {
        const looseDeducted = (item as typeof item & { looseUnitsDeducted?: number }).looseUnitsDeducted ?? 0;
        if (looseDeducted > 0) {
          if (typeof (tx as any).$queryRawUnsafe === 'function') {
            await tx.$queryRawUnsafe(
              `SELECT "id" FROM "Batch" WHERE "id" = $1 AND "tenantId" = $2 AND "storeId" = $3 FOR UPDATE`,
              item.batchId,
              tenantId,
              sale.storeId,
            );
          }
          const currentBatch = await tx.batch.findFirst({
            where: { id: item.batchId, tenantId, storeId: sale.storeId },
            select: { quantityRemaining: true, looseUnitsRemaining: true },
          });
          if (!currentBatch) {
            throw new NotFoundException(`Batch "${item.batchId}" not found for sale store`);
          }
          const packSize = getPackSizeFromAttributes(item.product?.attributes);
          const restored = addLooseUnitsToBatch(
            currentBatch.quantityRemaining,
            currentBatch.looseUnitsRemaining ?? 0,
            looseDeducted,
            packSize,
          );
          const batchRestore = await tx.batch.updateMany({
            where: { id: item.batchId, tenantId, storeId: sale.storeId },
            data: {
              quantityRemaining: restored.newQuantityRemaining,
              looseUnitsRemaining: restored.newLooseUnitsRemaining,
            },
          });
          if (batchRestore.count === 0) {
            throw new NotFoundException(`Batch "${item.batchId}" not found for sale store`);
          }
        } else {
          const packsToRestore = item.stockDeducted && item.stockDeducted > 0
            ? item.stockDeducted
            : item.quantity;

          const batchRestore = await tx.batch.updateMany({
            where: { id: item.batchId, tenantId, storeId: sale.storeId },
            data: {
              quantityRemaining: {
                increment: packsToRestore,
              },
            },
          });
          if (batchRestore.count === 0) {
            throw new NotFoundException(`Batch "${item.batchId}" not found for sale store`);
          }
        }
      }

      // Revert customer credit balance if sale was on credit
      if (sale.status === SaleStatus.ON_CREDIT && sale.customerId) {
        const custRestore = await tx.customer.updateMany({
          where: { id: sale.customerId, tenantId },
          data: {
            creditBalance: {
              decrement: sale.totalAmount,
            },
          },
        });
        if (custRestore.count === 0) {
          throw new NotFoundException(`Customer "${sale.customerId}" not found`);
        }
      }

      // Write AuditLog entry
      await tx.auditLog.create({
        data: {
          tenantId,
          userId,
          action: 'SALE_VOIDED',
          entityType: 'Sale',
          entityId: sale.id,
          metadata: {
            receiptNumber: sale.receiptNumber,
            totalAmount: Number(sale.totalAmount),
            reason: reason?.trim() || 'Voided by staff',
            voidedAt: new Date().toISOString(),
          },
        },
      });

      const gatewayRefs = (sale.payments ?? [])
        .map((p) => p.gatewayRef)
        .filter((ref): ref is string => Boolean(ref));

      return {
        response: {
          success: true,
          message: `Sale #${sale.receiptNumber} has been successfully voided and inventory stock was restored.`,
          saleId: sale.id,
          status: SaleStatus.VOIDED,
          storeId: sale.storeId,
          wasOnCredit: sale.status === SaleStatus.ON_CREDIT,
        },
        gatewayRefs,
      };
    });

    await this.cache.invalidateStoreInventory(tenantId, result.response.storeId);
    if (result.response.wasOnCredit) {
      await this.cache.del(`customers:summary:${tenantId}`);
    }
    for (const ref of result.gatewayRefs) {
      await this.cache.del(`idempotency:sale:${tenantId}:${ref}`);
    }

    return result.response;
  }

  /**
   * Step 3.8 — Return processing [transactional]
   * Atomically records Return and ReturnItems, increments batch inventory stock,
   * enforces return limits, calculates proportional refunds, reverts credit ledger,
   * and creates an AuditLog entry.
   */
  async createReturn(tenantId: string, userId: string, dto: CreateReturnDto) {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('At least one item must be selected for return');
    }

    const trimmedClientReturnId = dto.clientReturnId?.trim() || null;
    const idempotencyKey = trimmedClientReturnId
      ? `idempotency:return:${tenantId}:${trimmedClientReturnId}`
      : null;
    if (idempotencyKey) {
      const cachedReturn = await this.cache.get<any>(idempotencyKey);
      if (cachedReturn) {
        return cachedReturn;
      }
    }

    const trimmedReason = dto.reason.trim();
    if (!trimmedReason) {
      throw new BadRequestException('Return reason is required');
    }

    const returnInclude = {
      returnItems: {
        include: {
          saleItem: {
            include: {
              product: { select: { id: true, name: true, barcode: true, genericName: true, attributes: true } },
              batch: { select: { id: true, batchNumber: true, expiryDate: true } },
            },
          },
        },
      },
      sale: {
        select: {
          id: true,
          receiptNumber: true,
          totalAmount: true,
          createdAt: true,
          storeId: true,
          customerId: true,
          customer: {
            select: { id: true, name: true, phone: true },
          },
          store: {
            select: { id: true, name: true },
          },
        },
      },
      processedByUser: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    };

    let txResult: { record: any; deduplicated: boolean };
    try {
      txResult = await this.prisma.$transaction(async (tx) => {
        // 0. Serialize returns per sale to prevent concurrent race conditions
        // from over-returning quantities or over-incrementing batch stock.
        if (typeof (tx as any).$queryRawUnsafe === 'function') {
          await tx.$queryRawUnsafe(
            `SELECT "id" FROM "Sale" WHERE "id" = $1 AND "tenantId" = $2 FOR UPDATE`,
            dto.saleId,
            tenantId,
          );
        }

        // Durable DB idempotency check inside transaction (prevents duplicate returns on Redis miss/outage)
        if (trimmedClientReturnId && typeof tx.return?.findFirst === 'function') {
          const existingReturn = await tx.return.findFirst({
            where: { tenantId, clientReturnId: trimmedClientReturnId },
            include: returnInclude,
          });
          if (existingReturn) {
            return { record: existingReturn, deduplicated: true };
          }
        }

      // 1. Fetch sale with existing returns and items after acquiring the row lock
      const sale = await tx.sale.findFirst({
        where: { id: dto.saleId, tenantId },
        include: {
          saleItems: {
            include: {
              returnItems: true,
              product: { select: { id: true, name: true, barcode: true, genericName: true, attributes: true } },
              batch: { select: { id: true, batchNumber: true } },
            },
          },
          customer: true,
        },
      });

      if (!sale) {
        throw new NotFoundException(`Sale transaction with ID "${dto.saleId}" not found`);
      }

      if (sale.status === SaleStatus.VOIDED) {
        throw new BadRequestException('Cannot process returns against a voided sale');
      }

      const refundMethod =
        dto.refundMethod?.toUpperCase().trim() ||
        (sale.status === SaleStatus.ON_CREDIT ? 'CREDIT' : 'CASH');

      if (!['CASH', 'CREDIT', 'DIGITAL'].includes(refundMethod)) {
        throw new BadRequestException(`Invalid refund method "${refundMethod}". Allowed: CASH, CREDIT, DIGITAL.`);
      }

      if (refundMethod === 'CREDIT' && !sale.customerId) {
        throw new BadRequestException(
          'Cannot issue a Khata credit adjustment for a walk-in sale without a registered customer account.',
        );
      }

      if (sale.status === SaleStatus.ON_CREDIT && refundMethod !== 'CREDIT') {
        throw new BadRequestException(
          'Returns against an unpaid Khata credit sale must use CREDIT adjustment rather than cash or digital payout.',
        );
      }

      if (sale.status !== SaleStatus.ON_CREDIT && refundMethod === 'CREDIT') {
        throw new BadRequestException(
          'Khata CREDIT adjustment is only allowed for sales originally billed on credit (ON_CREDIT).',
        );
      }

      // Consolidate duplicate saleItemId entries in the request payload to prevent bypassing remainingReturnable
      const consolidatedItemsMap = new Map<string, number>();
      for (const reqItem of dto.items) {
        if (!reqItem.saleItemId || reqItem.quantity <= 0) {
          throw new BadRequestException('Each return item must specify a valid saleItemId and positive quantity');
        }
        consolidatedItemsMap.set(
          reqItem.saleItemId,
          (consolidatedItemsMap.get(reqItem.saleItemId) || 0) + reqItem.quantity,
        );
      }

      // Compute overall sale-level discount (beyond item-level discounts) so proportional refunds never exceed what the customer actually paid
      let totalItemNetBeforeOverall = 0;
      let totalItemDiscounts = 0;
      for (const si of sale.saleItems) {
        const gross = Number(si.unitPrice) * si.quantity;
        const itemDisc = Number(si.discount);
        totalItemDiscounts += itemDisc;
        totalItemNetBeforeOverall += Math.max(0, gross - itemDisc);
      }
      const overallSaleDiscount = Math.max(0, Number(sale.discountAmount || 0) - totalItemDiscounts);

      // Reconcile paid cents across ALL saleItems against Sale.totalAmount so multi-line/FEFO partial returns sum cleanly
      const saleTotalCents = Math.max(0, Math.round(Number(sale.totalAmount || 0) * 100));
      const itemRawShares = sale.saleItems.map((si) => {
        const lineGross = Number(si.unitPrice) * si.quantity;
        const lineDiscount = Number(si.discount);
        const lineNetBeforeOverall = Math.max(0, lineGross - lineDiscount);
        const lineOverallDiscountShare =
          totalItemNetBeforeOverall > 0 && overallSaleDiscount > 0
            ? overallSaleDiscount * (lineNetBeforeOverall / totalItemNetBeforeOverall)
            : 0;
        const lineTax = Number(si.taxApplied);
        const rawCents = Math.max(
          0,
          (lineNetBeforeOverall - lineOverallDiscountShare + lineTax) * 100,
        );
        return { id: si.id, rawCents };
      });
      const itemEffectiveCentsMap = new Map<string, number>();
      const sumRawCents = itemRawShares.reduce((acc, s) => acc + s.rawCents, 0);
      if (saleTotalCents === 0 || sumRawCents <= 0) {
        for (const s of itemRawShares) {
          itemEffectiveCentsMap.set(s.id, 0);
        }
      } else {
        const scaled = itemRawShares.map((s) => {
          const exactScaled = (s.rawCents / sumRawCents) * saleTotalCents;
          const floored = Math.floor(exactScaled);
          return { id: s.id, floored, remainder: exactScaled - floored };
        });
        const remainingCents = saleTotalCents - scaled.reduce((acc, s) => acc + s.floored, 0);
        const byRemainder = [...scaled].sort((a, b) => b.remainder - a.remainder);
        for (let i = 0; i < remainingCents && i < byRemainder.length; i++) {
          byRemainder[i].floored += 1;
        }
        for (const entry of scaled) {
          itemEffectiveCentsMap.set(entry.id, entry.floored);
        }
      }

      // 2. Validate return quantities and calculate proportional refund per item
      let totalRefund = 0;
      const preparedReturnItems: {
        saleItemId: string;
        batchId: string;
        quantity: number;
        packsToRestore: number;
        looseUnitsToRestore: number;
        packSize: number;
        unitPrice: number;
        refundAmount: number;
      }[] = [];

      for (const [saleItemId, requestedQty] of consolidatedItemsMap.entries()) {
        const saleItem = sale.saleItems.find((si) => si.id === saleItemId);
        if (!saleItem) {
          throw new BadRequestException(
            `Item "${saleItemId}" does not belong to receipt #${sale.receiptNumber}`,
          );
        }

        const previouslyReturned = saleItem.returnItems.reduce(
          (acc, ri) => acc + ri.quantity,
          0,
        );
        const remainingReturnable = saleItem.quantity - previouslyReturned;

        if (requestedQty > remainingReturnable) {
          throw new BadRequestException(
            `Cannot return ${requestedQty} units of ${saleItem.product.name}. Max returnable: ${remainingReturnable} (Purchased: ${saleItem.quantity}, Already returned: ${previouslyReturned})`,
          );
        }

        const itemEffectiveCents = itemEffectiveCentsMap.get(saleItem.id) ?? 0;
        const newCumulativeReturned = previouslyReturned + requestedQty;
        const cumulativeRefundTargetCents = Math.round(
          (itemEffectiveCents * newCumulativeReturned) / saleItem.quantity,
        );
        const previouslyRefundedCents = Math.round(
          saleItem.returnItems.reduce((acc, ri) => acc + Number(ri.refundAmount || 0), 0) * 100,
        );
        const refundCents = Math.max(0, cumulativeRefundTargetCents - previouslyRefundedCents);
        const refundAmount = refundCents / 100;
        const unitRefund =
          requestedQty > 0
            ? Math.round((refundAmount / requestedQty) * 100) / 100
            : 0;

        totalRefund += refundAmount;

        const saleItemLooseDeducted =
          (saleItem as typeof saleItem & { looseUnitsDeducted?: number }).looseUnitsDeducted ?? 0;
        const packSize = getPackSizeFromAttributes(
          (saleItem.product as typeof saleItem.product & { attributes?: unknown }).attributes,
        );

        let packsToRestore = 0;
        let looseUnitsToRestore = 0;
        if (saleItemLooseDeducted > 0) {
          // Exact loose-unit return restores individual units and re-packs full packs automatically
          looseUnitsToRestore = requestedQty;
        } else if (saleItem.stockDeducted && saleItem.stockDeducted > 0) {
          // Legacy or full-pack sale: compute packs to restore from cumulative target
          const cumulativeTarget = Math.floor(
            (saleItem.stockDeducted * newCumulativeReturned) / saleItem.quantity,
          );
          const alreadyRestored = Math.floor(
            (saleItem.stockDeducted * previouslyReturned) / saleItem.quantity,
          );
          packsToRestore = Math.max(0, cumulativeTarget - alreadyRestored);
        } else {
          packsToRestore = requestedQty;
        }

        preparedReturnItems.push({
          saleItemId: saleItem.id,
          batchId: saleItem.batchId,
          quantity: requestedQty,
          packsToRestore,
          looseUnitsToRestore,
          packSize,
          unitPrice: unitRefund,
          refundAmount,
        });
      }

      totalRefund = Math.round(totalRefund * 100) / 100;

      // 3. Generate human-readable Return number atomically
      const { formatted: returnNumber } = await this.prisma.nextSequence(tenantId, 'RETURN', undefined, tx);

      // 4. Create Return and ReturnItems
      const createdReturn = await tx.return.create({
        data: {
          tenantId,
          saleId: sale.id,
          processedByUserId: userId,
          returnNumber,
          clientReturnId: trimmedClientReturnId,
          reason: trimmedReason,
          notes: dto.notes?.trim() || null,
          refundAmount: new Prisma.Decimal(totalRefund),
          refundMethod,
          returnItems: {
            create: preparedReturnItems.map((item) => ({
              saleItemId: item.saleItemId,
              quantity: item.quantity,
              unitPrice: new Prisma.Decimal(item.unitPrice),
              refundAmount: new Prisma.Decimal(item.refundAmount),
            })),
          },
        },
        include: returnInclude,
      });

      // 5. Restore batch stock quantity atomically with tenant & store scoping
      let totalPacksRestored = 0;
      for (const item of preparedReturnItems) {
        if (item.looseUnitsToRestore > 0) {
          if (typeof (tx as any).$queryRawUnsafe === 'function') {
            await tx.$queryRawUnsafe(
              `SELECT "id" FROM "Batch" WHERE "id" = $1 AND "tenantId" = $2 AND "storeId" = $3 FOR UPDATE`,
              item.batchId,
              tenantId,
              sale.storeId,
            );
          }
          const currentBatch = await tx.batch.findFirst({
            where: { id: item.batchId, tenantId, storeId: sale.storeId },
            select: { quantityRemaining: true, looseUnitsRemaining: true },
          });
          if (!currentBatch) {
            throw new NotFoundException(`Batch "${item.batchId}" not found for sale store`);
          }
          const restored = addLooseUnitsToBatch(
            currentBatch.quantityRemaining,
            currentBatch.looseUnitsRemaining ?? 0,
            item.looseUnitsToRestore,
            item.packSize,
          );
          totalPacksRestored += restored.packsToAdd;
          const restoreRes = await tx.batch.updateMany({
            where: { id: item.batchId, tenantId, storeId: sale.storeId },
            data: {
              quantityRemaining: restored.newQuantityRemaining,
              looseUnitsRemaining: restored.newLooseUnitsRemaining,
            },
          });
          if (restoreRes.count === 0) {
            throw new NotFoundException(`Batch "${item.batchId}" not found for sale store`);
          }
        } else if (item.packsToRestore > 0) {
          totalPacksRestored += item.packsToRestore;
          const restoreRes = await tx.batch.updateMany({
            where: { id: item.batchId, tenantId, storeId: sale.storeId },
            data: {
              quantityRemaining: {
                increment: item.packsToRestore,
              },
            },
          });
          if (restoreRes.count === 0) {
            throw new NotFoundException(`Batch "${item.batchId}" not found for sale store`);
          }
        }
      }

      // 6. Adjust customer credit balance strictly when refundMethod is CREDIT and customer exists
      if (refundMethod === 'CREDIT' && sale.customerId) {
        const custRes = await tx.customer.updateMany({
          where: { id: sale.customerId, tenantId },
          data: {
            creditBalance: {
              decrement: new Prisma.Decimal(totalRefund),
            },
          },
        });
        if (custRes.count === 0) {
          throw new NotFoundException(`Customer "${sale.customerId}" not found`);
        }
      }

      // 7. Write AuditLog entry
      await tx.auditLog.create({
        data: {
          tenantId,
          userId,
          action: 'SALE_RETURN_PROCESSED',
          entityType: 'Return',
          entityId: createdReturn.id,
          metadata: {
            returnNumber,
            saleId: sale.id,
            receiptNumber: sale.receiptNumber,
            refundAmount: totalRefund,
            refundMethod,
            itemsCount: preparedReturnItems.length,
            quantityRestored: totalPacksRestored,
            reason: trimmedReason,
          },
        },
      });

        return { record: createdReturn, deduplicated: false };
      });
    } catch (err: any) {
      if (trimmedClientReturnId && err?.code === 'P2002' && typeof this.prisma.return?.findFirst === 'function') {
        const existingReturn = await this.prisma.return.findFirst({
          where: { tenantId, clientReturnId: trimmedClientReturnId },
          include: returnInclude,
        });
        if (existingReturn) {
          txResult = { record: existingReturn, deduplicated: true };
        } else {
          throw err;
        }
      } else {
        throw err;
      }
    }

    const result = txResult.record;

    if (!txResult.deduplicated) {
      await Promise.all([
        this.cache.invalidateStoreInventory(tenantId, result.sale?.storeId),
        this.cache.del(`returns:summary:${tenantId}:all`),
        result.sale?.storeId ? this.cache.del(`returns:summary:${tenantId}:${result.sale.storeId}`) : Promise.resolve(),
        result.refundMethod === 'CREDIT' ? this.cache.del(`customers:summary:${tenantId}`) : Promise.resolve(),
      ]);
    }

    if (idempotencyKey) {
      await this.cache.set(idempotencyKey, result, 86400);
    }

    return result;
  }

  /**
   * Query return transactions with pagination, store filter, and search
   */
  async getReturns(tenantId: string, query: QueryReturnsDto) {
    const { search, refundMethod, page = 1, limit = 20 } = query;
    const storeId = query.storeId && query.storeId !== 'all' ? query.storeId : undefined;
    const skip = (page - 1) * limit;

    const baseStoreWhere: Prisma.ReturnWhereInput = {
      tenantId,
      ...(storeId && {
        sale: {
          storeId,
        },
      }),
    };

    const where: Prisma.ReturnWhereInput = {
      ...baseStoreWhere,
      ...(refundMethod && refundMethod !== 'ALL' && {
        refundMethod: refundMethod.toUpperCase().trim(),
      }),
      ...(search && {
        OR: [
          { returnNumber: { contains: search, mode: 'insensitive' } },
          { sale: { receiptNumber: { contains: search, mode: 'insensitive' } } },
          { sale: { customer: { name: { contains: search, mode: 'insensitive' } } } },
          { sale: { customer: { phone: { contains: search, mode: 'insensitive' } } } },
          { reason: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const summaryCacheKey = `returns:summary:${tenantId}:${storeId || 'all'}`;

    const [returns, total, summary] = await Promise.all([
      this.prisma.return.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          sale: {
            select: {
              id: true,
              receiptNumber: true,
              totalAmount: true,
              createdAt: true,
              customer: {
                select: { id: true, name: true, phone: true },
              },
              store: {
                select: { id: true, name: true },
              },
            },
          },
          processedByUser: {
            select: { id: true, name: true, email: true },
          },
          returnItems: {
            include: {
              saleItem: {
                include: {
                  product: { select: { id: true, name: true, barcode: true, genericName: true, attributes: true } },
                  batch: { select: { id: true, batchNumber: true, expiryDate: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.return.count({ where }),
      this.cache.wrap(summaryCacheKey, 45, async () => {
        const [storeTotals, storeReturnItems, todayReturnsCount] = await Promise.all([
          this.prisma.return.aggregate({
            where: baseStoreWhere,
            _count: { id: true },
            _sum: { refundAmount: true },
          }),
          this.prisma.returnItem.findMany({
            where: {
              return: baseStoreWhere,
            },
            orderBy: [
              { return: { createdAt: 'asc' } },
              { id: 'asc' },
            ],
            select: {
              saleItemId: true,
              quantity: true,
              saleItem: {
                select: {
                  quantity: true,
                  stockDeducted: true,
                  looseUnitsDeducted: true,
                },
              },
            },
          }),
          this.prisma.return.count({
            where: {
              ...baseStoreWhere,
              createdAt: { gte: startOfToday },
            },
          }),
        ]);

        const cumulativeReturnedBySaleItem = new Map<string, number>();
        let totalUnitsRestocked = 0;
        for (const ri of storeReturnItems) {
          const prevQty = cumulativeReturnedBySaleItem.get(ri.saleItemId) ?? 0;
          const nextQty = prevQty + ri.quantity;
          cumulativeReturnedBySaleItem.set(ri.saleItemId, nextQty);

          const looseDeducted = ri.saleItem?.looseUnitsDeducted ?? 0;
          const stockDeducted = ri.saleItem?.stockDeducted ?? 0;
          const soldQty = ri.saleItem?.quantity ?? 0;
          if (looseDeducted > 0) {
            totalUnitsRestocked += ri.quantity;
          } else if (stockDeducted > 0 && soldQty > 0) {
            const targetAfter = Math.floor((stockDeducted * nextQty) / soldQty);
            const targetBefore = Math.floor((stockDeducted * prevQty) / soldQty);
            totalUnitsRestocked += Math.max(0, targetAfter - targetBefore);
          } else {
            totalUnitsRestocked += ri.quantity;
          }
        }

        return {
          totalReturns: storeTotals._count.id || 0,
          totalRefundAmount: Number(storeTotals._sum.refundAmount || 0),
          totalUnitsRestocked,
          todayReturnsCount,
        };
      }),
    ]);

    // Resolve walk-in customer names recorded in SALE_CREATE audit logs for sales without a Customer entity
    const saleIdsWithoutCustomer = Array.from(
      new Set(returns.filter((r) => !r.sale.customer).map((r) => r.sale.id)),
    );
    const walkInAuditMap = new Map<string, { name: string; phone?: string | null }>();
    if (saleIdsWithoutCustomer.length > 0) {
      const audits = await this.prisma.auditLog.findMany({
        where: {
          tenantId,
          entityType: 'Sale',
          entityId: { in: saleIdsWithoutCustomer },
          action: 'SALE_CREATE',
        },
        select: { entityId: true, metadata: true },
      });
      for (const a of audits) {
        const meta = a.metadata as Record<string, unknown> | null;
        if (meta?.customerName && typeof meta.customerName === 'string') {
          walkInAuditMap.set(a.entityId, {
            name: meta.customerName,
            phone: typeof meta.customerPhone === 'string' ? meta.customerPhone : null,
          });
        }
      }
    }

    const enrichedReturns = returns.map((r) => {
      if (!r.sale.customer && walkInAuditMap.has(r.sale.id)) {
        const walkIn = walkInAuditMap.get(r.sale.id)!;
        return {
          ...r,
          sale: {
            ...r.sale,
            customer: {
              id: 'walkin',
              name: walkIn.name,
              phone: walkIn.phone || null,
            },
          },
        };
      }
      return r;
    });

    return {
      data: enrichedReturns,
      summary,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get return details by ID
   */
  async getReturnById(tenantId: string, id: string) {
    const returnRecord = await this.prisma.return.findFirst({
      where: { id, tenantId },
      include: {
        sale: {
          include: {
            customer: true,
            store: true,
            saleItems: {
              include: {
                product: true,
                batch: true,
              },
            },
          },
        },
        processedByUser: {
          select: { id: true, name: true, email: true },
        },
        returnItems: {
          include: {
            saleItem: {
              include: {
                product: { select: { id: true, name: true, barcode: true, genericName: true, attributes: true } },
                batch: { select: { id: true, batchNumber: true, expiryDate: true } },
              },
            },
          },
        },
      },
    });

    if (!returnRecord) {
      throw new NotFoundException(`Return transaction with ID "${id}" not found`);
    }

    return returnRecord;
  }

  /**
   * Step 3.13 — Digital invoice delivery
   * Sends the sales receipt to the customer via WhatsApp/SMS
   */
  async sendDigitalInvoice(
    tenantId: string,
    userId: string,
    saleId: string,
    phone?: string,
  ) {
    const result = await this.notificationsService.sendSaleInvoice(tenantId, saleId, phone);

    // Audit log
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId,
        action: 'DIGITAL_INVOICE_SENT',
        entityType: 'Sale',
        entityId: saleId,
        metadata: {
          recipient: result.recipient,
          channel: result.channel,
          status: result.status,
        },
      },
    });

    return result;
  }
}

