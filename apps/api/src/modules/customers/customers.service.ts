import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisCacheService } from '../cache/redis-cache.service';
import { CreateCustomerDto } from './dtos/create-customer.dto';
import { UpdateCustomerDto } from './dtos/update-customer.dto';
import { CustomerQueryDto } from './dtos/customer-query.dto';
import { RecordKhataPaymentDto } from './dtos/record-payment.dto';
import { Prisma, PaymentStatus, SaleStatus } from '@prisma/client';

export interface LedgerEntry {
  id: string;
  type: 'DEBIT_SALE' | 'CREDIT_PAYMENT';
  date: string;
  reference: string;
  description: string;
  debit: number; // Increases debt
  credit: number; // Decreases debt
  balance: number; // Running balance after this entry
  method?: string;
  receiptNumber?: string;
}

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: RedisCacheService,
  ) {}

  async invalidateCustomerCache(tenantId: string) {
    await this.cache.del(`customers:summary:${tenantId}`);
  }

  async create(tenantId: string, dto: CreateCustomerDto) {
    const cleanName = dto.name.trim();
    const cleanPhone = dto.phone?.trim() || null;
    const cleanEmail = dto.email?.trim().toLowerCase() || null;
    const cleanAddress = dto.address?.trim() || null;
    const initialBalance = dto.initialCreditBalance ? Number(dto.initialCreditBalance) : 0;

    const customer = await this.prisma.customer.create({
      data: {
        tenantId,
        name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        address: cleanAddress,
        creditBalance: new Prisma.Decimal(initialBalance),
      },
    });

    await this.invalidateCustomerCache(tenantId);
    return customer;
  }

  async findAll(tenantId: string, query: CustomerQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.CustomerWhereInput = { tenantId };

    if (query.search && query.search.trim()) {
      const term = query.search.trim();
      const digitsOnly = term.replace(/\D/g, '');
      const orConditions: Prisma.CustomerWhereInput[] = [
        { name: { contains: term, mode: 'insensitive' } },
        { phone: { contains: term } },
        { email: { contains: term, mode: 'insensitive' } },
      ];
      if (digitsOnly && digitsOnly.length >= 3 && digitsOnly !== term) {
        orConditions.push({ phone: { contains: digitsOnly } });
      }
      where.OR = orConditions;
    }

    if (query.hasBalance === 'true' || query.hasBalance === 'debt') {
      where.creditBalance = { gt: new Prisma.Decimal(0) };
    } else if (query.hasBalance === 'advance') {
      where.creditBalance = { lt: new Prisma.Decimal(0) };
    } else if (query.hasBalance === 'false' || query.hasBalance === 'settled') {
      where.creditBalance = { equals: new Prisma.Decimal(0) };
    }

    const summaryCacheKey = `customers:summary:${tenantId}`;

    const [customers, total, summary] = await Promise.all([
      this.prisma.customer.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ creditBalance: 'desc' }, { name: 'asc' }],
        include: {
          _count: {
            select: { sales: true, payments: true },
          },
        },
      }),
      this.prisma.customer.count({ where }),
      this.cache.wrap(summaryCacheKey, 45, async () => {
        const [allCustomersCount, creditSumResult, debtorsCount, advanceSumResult, advanceCount] = await Promise.all([
          this.prisma.customer.count({ where: { tenantId } }),
          this.prisma.customer.aggregate({
            where: { tenantId, creditBalance: { gt: new Prisma.Decimal(0) } },
            _sum: { creditBalance: true },
          }),
          this.prisma.customer.count({
            where: { tenantId, creditBalance: { gt: new Prisma.Decimal(0) } },
          }),
          this.prisma.customer.aggregate({
            where: { tenantId, creditBalance: { lt: new Prisma.Decimal(0) } },
            _sum: { creditBalance: true },
          }),
          this.prisma.customer.count({
            where: { tenantId, creditBalance: { lt: new Prisma.Decimal(0) } },
          }),
        ]);

        return {
          totalCustomers: allCustomersCount,
          totalCreditOutstanding: Number(creditSumResult._sum.creditBalance || 0),
          customersWithBalanceCount: debtorsCount,
          totalAdvanceDeposits: Math.abs(Number(advanceSumResult?._sum?.creditBalance || 0)),
          advanceCustomersCount: advanceCount,
        };
      }),
    ]);

    return {
      data: customers.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        email: c.email,
        address: c.address,
        creditBalance: Number(c.creditBalance),
        totalSalesCount: c._count.sales,
        totalPaymentsCount: c._count.payments,
        createdAt: c.createdAt.toISOString(),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      summary,
    };
  }

  async search(tenantId: string, term?: string) {
    if (!term || !term.trim()) {
      const topCustomers = await this.prisma.customer.findMany({
        where: { tenantId },
        take: 10,
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          phone: true,
          creditBalance: true,
          address: true,
        },
      });
      return topCustomers.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        address: c.address,
        creditBalance: Number(c.creditBalance),
      }));
    }

    const cleanTerm = term.trim();
    const digitsOnly = cleanTerm.replace(/\D/g, '');
    const orConditions: Prisma.CustomerWhereInput[] = [
      { name: { contains: cleanTerm, mode: 'insensitive' } },
      { phone: { contains: cleanTerm } },
    ];
    if (digitsOnly && digitsOnly.length >= 3 && digitsOnly !== cleanTerm) {
      orConditions.push({ phone: { contains: digitsOnly } });
    }

    const customers = await this.prisma.customer.findMany({
      where: {
        tenantId,
        OR: orConditions,
      },
      take: 10,
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        phone: true,
        address: true,
        creditBalance: true,
      },
    });

    return customers.map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone,
      address: c.address,
      creditBalance: Number(c.creditBalance),
    }));
  }

  async findOne(tenantId: string, id: string) {
    const [customer, salesAggregate] = await Promise.all([
      this.prisma.customer.findFirst({
        where: { id, tenantId },
        include: {
          sales: {
            take: 10,
            orderBy: { createdAt: 'desc' },
            include: {
              store: { select: { id: true, name: true } },
              saleItems: {
                include: {
                  product: { select: { name: true, unit: true } },
                },
              },
            },
          },
          payments: {
            take: 10,
            orderBy: { createdAt: 'desc' },
          },
          _count: {
            select: { sales: true, payments: true },
          },
        },
      }),
      this.prisma.sale.aggregate({
        where: { customerId: id, tenantId, status: { not: SaleStatus.VOIDED } },
        _sum: { totalAmount: true },
      }),
    ]);

    if (!customer) {
      throw new NotFoundException(`Customer with ID "${id}" not found`);
    }

    return {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      address: customer.address,
      creditBalance: Number(customer.creditBalance),
      totalSpent: Number(salesAggregate._sum.totalAmount || 0),
      totalSalesCount: customer._count.sales,
      totalPaymentsCount: customer._count.payments,
      createdAt: customer.createdAt.toISOString(),
      updatedAt: customer.updatedAt.toISOString(),
      recentSales: customer.sales.map((s) => ({
        id: s.id,
        receiptNumber: s.receiptNumber,
        totalAmount: Number(s.totalAmount),
        status: s.status,
        storeName: s.store.name,
        itemsCount: s.saleItems.length,
        createdAt: s.createdAt.toISOString(),
      })),
      recentPayments: customer.payments.map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        method: p.method,
        status: p.status,
        saleId: p.saleId,
        createdAt: p.createdAt.toISOString(),
      })),
    };
  }

  async update(tenantId: string, id: string, dto: UpdateCustomerDto) {
    const customer = await this.prisma.customer.findFirst({
      where: { id, tenantId },
    });

    if (!customer) {
      throw new NotFoundException(`Customer with ID "${id}" not found`);
    }

    return this.prisma.customer.update({
      where: { id },
      data: {
        name: dto.name !== undefined ? dto.name.trim() : undefined,
        phone: dto.phone !== undefined ? dto.phone?.trim() || null : undefined,
        email: dto.email !== undefined ? dto.email?.trim().toLowerCase() || null : undefined,
        address: dto.address !== undefined ? dto.address?.trim() || null : undefined,
      },
    });
  }

  async remove(tenantId: string, id: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id, tenantId },
      include: {
        _count: {
          select: { sales: true, payments: true },
        },
      },
    });

    if (!customer) {
      throw new NotFoundException(`Customer with ID "${id}" not found`);
    }

    if (Number(customer.creditBalance) !== 0) {
      const bal = Number(customer.creditBalance);
      const primaryStore = await this.prisma.store?.findFirst?.({
        where: { tenantId, isActive: true },
        select: { currency: true },
        orderBy: { createdAt: 'asc' },
      });
      const currency = primaryStore?.currency || 'PKR';
      throw new BadRequestException(
        bal > 0
          ? `Cannot delete customer with an active Khata credit balance of ${currency} ${bal.toLocaleString()}. Settle the account first.`
          : `Cannot delete customer with an active advance deposit balance of ${currency} ${Math.abs(bal).toLocaleString()}. Settle the account first.`,
      );
    }

    if (customer._count.sales > 0) {
      throw new BadRequestException(
        `Cannot delete customer with ${customer._count.sales} associated billing receipts. Customer records are preserved for audit compliance.`,
      );
    }

    if (customer._count.payments > 0) {
      throw new BadRequestException(
        `Cannot delete customer with ${customer._count.payments} recorded payment transactions. Customer ledger history is preserved for financial audit compliance.`,
      );
    }

    const deleted = await this.prisma.customer.delete({
      where: { id },
    });

    await this.invalidateCustomerCache(tenantId);
    return deleted;
  }

  async getLedger(tenantId: string, customerId: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, tenantId },
    });

    if (!customer) {
      throw new NotFoundException(`Customer with ID "${customerId}" not found`);
    }

    // Execute credit sales, payments, and credit returns concurrently in parallel
    const [creditSales, payments, creditReturns] = await Promise.all([
      // 1. Fetch all Credit Sales
      this.prisma.sale.findMany({
        where: {
          tenantId,
          customerId,
          status: SaleStatus.ON_CREDIT,
        },
        include: {
          store: { select: { name: true } },
          saleItems: {
            include: {
              product: { select: { name: true } },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      // 2. Fetch all Payments recorded for this customer
      this.prisma.payment.findMany({
        where: {
          tenantId,
          customerId,
          status: PaymentStatus.COMPLETED,
        },
        orderBy: { createdAt: 'asc' },
      }),
      // 3. Fetch all Returns where refund was issued as store credit
      this.prisma.return.findMany({
        where: {
          tenantId,
          refundMethod: 'CREDIT',
          sale: {
            customerId,
          },
        },
        include: {
          sale: { select: { receiptNumber: true } },
          returnItems: {
            include: {
              saleItem: {
                include: {
                  product: { select: { name: true } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    // 4. Unify into chronological timeline entries
    const rawEntries: Array<{
      id: string;
      type: 'DEBIT_SALE' | 'CREDIT_PAYMENT';
      date: Date;
      reference: string;
      description: string;
      debit: number;
      credit: number;
      method?: string;
      receiptNumber?: string;
    }> = [];

    // Credit Sales are debits (add to debt)
    for (const sale of creditSales) {
      const itemsSummary = sale.saleItems
        .map((si) => si.product.name)
        .slice(0, 3)
        .join(', ');
      const moreCount = sale.saleItems.length > 3 ? ` +${sale.saleItems.length - 3} more` : '';

      rawEntries.push({
        id: `sale-${sale.id}`,
        type: 'DEBIT_SALE',
        date: sale.createdAt,
        reference: sale.receiptNumber || `SALE-${sale.id.slice(0, 8)}`,
        description: `POS Credit Sale (${sale.store.name}) - ${itemsSummary}${moreCount}`,
        debit: Number(sale.totalAmount),
        credit: 0,
        receiptNumber: sale.receiptNumber || undefined,
      });
    }

    // Khata repayments (settlements where saleId is null or payment method was CASH/DIGITAL towards balance)
    for (const payment of payments) {
      // If payment has a saleId that was already marked COMPLETED, it was paid on the spot and didn't touch credit balance.
      // Standalone debt repayments (saleId === null) decrement the customer's balance.
      if (!payment.saleId) {
        rawEntries.push({
          id: `pay-${payment.id}`,
          type: 'CREDIT_PAYMENT',
          date: payment.createdAt,
          reference: payment.gatewayRef || `PAY-${payment.id.slice(0, 8)}`,
          description: `Khata Debt Repayment (${payment.method})`,
          debit: 0,
          credit: Number(payment.amount),
          method: payment.method,
        });
      }
    }

    // Store credit return refunds are credits (decrease debt or increase advance)
    for (const ret of creditReturns) {
      const returnedItemsSummary = ret.returnItems
        .map((ri) => ri.saleItem.product.name)
        .slice(0, 3)
        .join(', ');
      const moreReturned = ret.returnItems.length > 3 ? ` +${ret.returnItems.length - 3} more` : '';

      rawEntries.push({
        id: `return-${ret.id}`,
        type: 'CREDIT_PAYMENT',
        date: ret.createdAt,
        reference: ret.returnNumber || `RET-${ret.id.slice(0, 8)}`,
        description: `Credit Return Refund (Receipt #${ret.sale.receiptNumber || 'N/A'}) - ${returnedItemsSummary}${moreReturned}`,
        debit: 0,
        credit: Number(ret.refundAmount),
        method: 'CREDIT_NOTE',
        receiptNumber: ret.sale.receiptNumber || undefined,
      });
    }

    // Sort all entries chronologically
    rawEntries.sort((a, b) => a.date.getTime() - b.date.getTime());

    const totalDebits = rawEntries.reduce((sum, e) => sum + e.debit, 0);
    const totalCredits = rawEntries.reduce((sum, e) => sum + e.credit, 0);
    const openingBalance = Math.round((Number(customer.creditBalance) + totalCredits - totalDebits) * 100) / 100;

    const entries: LedgerEntry[] = [];
    let runningBalance = 0;

    // If an initial balance was recorded at customer creation that wasn't generated by a sale/payment in the system
    if (openingBalance !== 0) {
      runningBalance = openingBalance;
      entries.push({
        id: `opening-${customer.id}`,
        type: openingBalance > 0 ? 'DEBIT_SALE' : 'CREDIT_PAYMENT',
        date: customer.createdAt.toISOString(),
        reference: 'OPENING-BALANCE',
        description:
          openingBalance > 0
            ? 'Opening / Migrated Khata Balance'
            : 'Opening / Advance Deposit Balance',
        debit: openingBalance > 0 ? openingBalance : 0,
        credit: openingBalance < 0 ? Math.abs(openingBalance) : 0,
        balance: openingBalance,
      });
    }

    for (const e of rawEntries) {
      runningBalance = runningBalance + e.debit - e.credit;
      entries.push({
        id: e.id,
        type: e.type,
        date: e.date.toISOString(),
        reference: e.reference,
        description: e.description,
        debit: e.debit,
        credit: e.credit,
        balance: Math.round(runningBalance * 100) / 100,
        method: e.method,
        receiptNumber: e.receiptNumber,
      });
    }

    const grandTotalDebits = totalDebits + (openingBalance > 0 ? openingBalance : 0);
    const grandTotalCredits = totalCredits + (openingBalance < 0 ? Math.abs(openingBalance) : 0);

    return {
      customer: {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        currentCreditBalance: Number(customer.creditBalance),
      },
      summary: {
        openingBalance,
        totalDebits: grandTotalDebits,
        totalCredits: grandTotalCredits,
        computedBalance: Math.round((grandTotalDebits - grandTotalCredits) * 100) / 100,
        currentBalance: Number(customer.creditBalance),
      },
      entries,
    };
  }

  async recordKhataPayment(
    tenantId: string,
    customerId: string,
    userId: string,
    dto: RecordKhataPaymentDto,
  ) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, tenantId },
    });

    if (!customer) {
      throw new NotFoundException(`Customer with ID "${customerId}" not found`);
    }

    const paymentAmount = Number(dto.amount);
    if (paymentAmount <= 0) {
      throw new BadRequestException('Payment amount must be greater than zero');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      // 1. Create standalone Payment record
      const payment = await tx.payment.create({
        data: {
          tenantId,
          customerId,
          saleId: null,
          amount: new Prisma.Decimal(paymentAmount),
          method: dto.method,
          status: PaymentStatus.COMPLETED,
          gatewayRef: dto.gatewayRef || `KHATA-${Date.now().toString().slice(-6)}`,
        },
      });

      // 2. Decrement customer creditBalance
      const updatedCustomer = await tx.customer.update({
        where: { id: customerId },
        data: {
          creditBalance: {
            decrement: new Prisma.Decimal(paymentAmount),
          },
        },
      });

      // 3. Write AuditLog entry
      await tx.auditLog.create({
        data: {
          tenantId,
          userId,
          action: 'KHATA_PAYMENT_RECORDED',
          entityType: 'Customer',
          entityId: customerId,
          metadata: {
            paymentId: payment.id,
            amount: paymentAmount,
            method: dto.method,
            previousBalance: Number(customer.creditBalance),
            newBalance: Number(updatedCustomer.creditBalance),
            notes: dto.notes,
          },
        },
      });

      const primaryStore = await tx.store?.findFirst?.({
        where: { tenantId, isActive: true },
        select: { currency: true },
        orderBy: { createdAt: 'asc' },
      });
      const currency = primaryStore?.currency || 'PKR';

      return {
        success: true,
        message: `Payment of ${currency} ${paymentAmount.toLocaleString()} recorded successfully for ${customer.name}`,
        payment: {
          id: payment.id,
          amount: Number(payment.amount),
          method: payment.method,
          reference: payment.gatewayRef,
          createdAt: payment.createdAt.toISOString(),
        },
        newCreditBalance: Number(updatedCustomer.creditBalance),
      };
    });

    await this.invalidateCustomerCache(tenantId);
    return result;
  }
}
