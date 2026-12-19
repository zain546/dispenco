import { randomBytes } from 'crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { BillingInvoiceStatus, Prisma, SubscriptionStatus } from '@prisma/client';
import {
  AdminInvoiceSummary,
  AdminOverviewResponse,
  AdminPaginatedResponse,
  AdminSystemHealthResponse,
  AdminTenantDetail,
  AdminTenantSubscriptionSummary,
  AdminTenantSummary,
  AdminUserSummary,
  AdminWebhookEventSummary,
  EffectiveSubscriptionStatus,
  PlatformAuditLogEntry,
  STARTER_PLAN,
} from '@dispenco/types';
import { PrismaService } from '../prisma/prisma.service';
import { RedisCacheService } from '../cache/redis-cache.service';
import { SubscriptionService } from '../billing/subscription.service';
import { HealthService, HealthCheckResult } from '../health/health.service';
import { JobsService } from '../jobs/jobs.service';
import { SearchService } from '../search/search.service';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import {
  ExtendTrialDto,
  ListAuditLogsQueryDto,
  ListInvoicesQueryDto,
  ListTenantsQueryDto,
  ListUsersQueryDto,
  ListWebhooksQueryDto,
  RenewSubscriptionDto,
  UpdateSubscriptionStatusDto,
  UpdateUserStatusDto,
} from './dtos/admin.dtos';

const MS_PER_DAY = 1000 * 60 * 60 * 24;

type SubscriptionWithPlan = {
  id: string;
  status: SubscriptionStatus;
  trialEndsAt: Date;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  plan: {
    code: string;
    name: string;
    priceMinor: number;
  };
};

export function evaluateSubscriptionSummary(
  sub: SubscriptionWithPlan,
  now: Date = new Date(),
): AdminTenantSubscriptionSummary {
  const isTrial = sub.status === SubscriptionStatus.TRIALING;
  const expirationDate = isTrial ? sub.trialEndsAt : (sub.currentPeriodEnd || sub.trialEndsAt);
  const msRemaining = expirationDate.getTime() - now.getTime();
  const daysRemaining = Math.max(0, Math.ceil(msRemaining / MS_PER_DAY));
  const isExpired = now.getTime() > expirationDate.getTime();
  const effectiveStatus: EffectiveSubscriptionStatus =
    isExpired && sub.status !== SubscriptionStatus.CANCELED
      ? SubscriptionStatus.EXPIRED
      : sub.status;

  return {
    id: sub.id,
    rawStatus: sub.status,
    effectiveStatus,
    planCode: sub.plan.code,
    planName: sub.plan.name,
    pricePkr: sub.plan.priceMinor / 100,
    trialEndsAt: sub.trialEndsAt.toISOString(),
    currentPeriodStart: sub.currentPeriodStart ? sub.currentPeriodStart.toISOString() : null,
    currentPeriodEnd: sub.currentPeriodEnd ? sub.currentPeriodEnd.toISOString() : null,
    expiresAt: expirationDate.toISOString(),
    daysRemaining,
    isTrial,
    isExpired,
    cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
  };
}

function pickTenantOwner<
  T extends {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    createdAt: Date;
    userRoles: Array<{ role: { name: string } }>;
  },
>(users: T[]) {
  if (!users.length) return null;
  const owner = users.find((u) =>
    u.userRoles.some((ur) => ur.role.name.toLowerCase() === 'owner'),
  );
  if (owner) return owner;
  return [...users].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0] ?? null;
}

/**
 * Approved platform-admin exception to tenant isolation:
 * AdminService intentionally queries and mutates across tenants and is exclusively
 * exposed behind JwtAuthGuard + PlatformAdminGuard on /api/v1/admin/*.
 */
@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: RedisCacheService,
    private readonly subscriptionService: SubscriptionService,
    private readonly healthService: HealthService,
    private readonly jobsService: JobsService,
    private readonly searchService: SearchService,
  ) {}

  async getOverview(): Promise<AdminOverviewResponse> {
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * MS_PER_DAY);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * MS_PER_DAY);

    const [
      totalStores,
      activeStores,
      totalUsers,
      activeUsers,
      failedWebhooks7d,
      paidAllTimeAgg,
      paidLast30dAgg,
      tenants,
    ] = await Promise.all([
      this.prisma.store.count(),
      this.prisma.store.count({ where: { isActive: true } }),
      this.prisma.user.count(),
      this.prisma.user.count({ where: { isActive: true } }),
      this.prisma.billingWebhookEvent.count({
        where: {
          receivedAt: { gte: sevenDaysAgo },
          error: { not: null },
        },
      }),
      this.prisma.subscriptionInvoice.aggregate({
        where: { status: BillingInvoiceStatus.PAID },
        _sum: { amountMinor: true },
        _count: { _all: true },
      }),
      this.prisma.subscriptionInvoice.aggregate({
        where: {
          status: BillingInvoiceStatus.PAID,
          paidAt: { gte: thirtyDaysAgo },
        },
        _sum: { amountMinor: true },
      }),
      this.prisma.tenant.findMany({
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          createdAt: true,
          _count: { select: { stores: true } },
          subscription: {
            select: {
              id: true,
              status: true,
              trialEndsAt: true,
              currentPeriodStart: true,
              currentPeriodEnd: true,
              cancelAtPeriodEnd: true,
              plan: { select: { code: true, name: true, priceMinor: true } },
            },
          },
          users: {
            orderBy: { createdAt: 'asc' },
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              createdAt: true,
              userRoles: { select: { role: { select: { name: true } } } },
            },
          },
        },
      }),
    ]);

    const subCounts = {
      active: 0,
      trialing: 0,
      expiringSoon7d: 0,
      expired: 0,
      pastDue: 0,
      canceled: 0,
    };

    let estimatedMrrPkr = 0;
    let newSignups7d = 0;
    let newSignups30d = 0;
    const expiringSoon: AdminOverviewResponse['expiringSoon'] = [];

    for (const tenant of tenants) {
      if (tenant.createdAt >= sevenDaysAgo) newSignups7d += 1;
      if (tenant.createdAt >= thirtyDaysAgo) newSignups30d += 1;

      if (!tenant.subscription) {
        subCounts.trialing += 1;
        continue;
      }

      const summary = evaluateSubscriptionSummary(tenant.subscription, now);
      switch (summary.effectiveStatus) {
        case SubscriptionStatus.ACTIVE:
          subCounts.active += 1;
          estimatedMrrPkr += summary.pricePkr || STARTER_PLAN.monthlyPkr;
          break;
        case SubscriptionStatus.TRIALING:
          subCounts.trialing += 1;
          break;
        case SubscriptionStatus.EXPIRED:
          subCounts.expired += 1;
          break;
        case SubscriptionStatus.PAST_DUE:
          subCounts.pastDue += 1;
          break;
        case SubscriptionStatus.CANCELED:
          subCounts.canceled += 1;
          break;
      }

      if (
        !summary.isExpired &&
        (summary.effectiveStatus === SubscriptionStatus.TRIALING ||
          summary.effectiveStatus === SubscriptionStatus.ACTIVE) &&
        summary.daysRemaining <= 7
      ) {
        subCounts.expiringSoon7d += 1;
        const owner = pickTenantOwner(tenant.users);
        expiringSoon.push({
          tenantId: tenant.id,
          tenantName: tenant.name,
          ownerName: owner?.name ?? null,
          ownerEmail: owner?.email ?? null,
          ownerPhone: owner?.phone ?? null,
          effectiveStatus: summary.effectiveStatus,
          expiresAt: summary.expiresAt,
          daysRemaining: summary.daysRemaining,
          storeCount: tenant._count.stores,
        });
      }
    }

    expiringSoon.sort((a, b) => a.daysRemaining - b.daysRemaining);

    const recentSignups: AdminOverviewResponse['recentSignups'] = tenants.slice(0, 8).map((t) => {
      const owner = pickTenantOwner(t.users);
      const effectiveStatus = t.subscription
        ? evaluateSubscriptionSummary(t.subscription, now).effectiveStatus
        : SubscriptionStatus.TRIALING;
      return {
        tenantId: t.id,
        tenantName: t.name,
        ownerName: owner?.name ?? null,
        ownerEmail: owner?.email ?? null,
        ownerPhone: owner?.phone ?? null,
        createdAt: t.createdAt.toISOString(),
        effectiveStatus,
        storeCount: t._count.stores,
      };
    });

    return {
      counts: {
        tenants: tenants.length,
        stores: totalStores,
        activeStores,
        users: totalUsers,
        activeUsers,
        newSignups7d,
        newSignups30d,
        failedWebhooks7d,
      },
      subscriptions: subCounts,
      revenue: {
        currency: STARTER_PLAN.currency,
        estimatedMrrPkr: Math.round(estimatedMrrPkr),
        paidLast30dPkr: Math.round((paidLast30dAgg._sum.amountMinor ?? 0) / 100),
        paidAllTimePkr: Math.round((paidAllTimeAgg._sum.amountMinor ?? 0) / 100),
        paidInvoicesCount: paidAllTimeAgg._count._all,
      },
      expiringSoon: expiringSoon.slice(0, 20),
      recentSignups,
      generatedAt: now.toISOString(),
    };
  }

  async listTenants(query: ListTenantsQueryDto): Promise<AdminPaginatedResponse<AdminTenantSummary>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim();
    const statusFilter = query.status ?? 'ALL';
    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';
    const now = new Date();

    const where: Prisma.TenantWhereInput = search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            {
              users: {
                some: {
                  OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { email: { contains: search, mode: 'insensitive' } },
                    { phone: { contains: search, mode: 'insensitive' } },
                  ],
                },
              },
            },
          ],
        }
      : {};

    const tenants = await this.prisma.tenant.findMany({
      where,
      select: {
        id: true,
        name: true,
        createdAt: true,
        _count: {
          select: {
            stores: true,
            users: true,
            products: true,
            sales: true,
          },
        },
        subscription: {
          select: {
            id: true,
            status: true,
            trialEndsAt: true,
            currentPeriodStart: true,
            currentPeriodEnd: true,
            cancelAtPeriodEnd: true,
            plan: { select: { code: true, name: true, priceMinor: true } },
          },
        },
        users: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            createdAt: true,
            userRoles: { select: { role: { select: { name: true } } } },
          },
        },
      },
    });

    let mapped: AdminTenantSummary[] = tenants.map((t) => {
      const owner = pickTenantOwner(t.users);
      const subSummary = t.subscription ? evaluateSubscriptionSummary(t.subscription, now) : null;
      return {
        id: t.id,
        name: t.name,
        createdAt: t.createdAt.toISOString(),
        owner: owner
          ? {
              id: owner.id,
              name: owner.name,
              email: owner.email,
              phone: owner.phone,
            }
          : null,
        counts: {
          stores: t._count.stores,
          users: t._count.users,
          products: t._count.products,
          sales: t._count.sales,
        },
        lastSaleAt: null,
        subscription: subSummary,
      };
    });

    if (statusFilter !== 'ALL') {
      mapped = mapped.filter((t) => {
        if (!t.subscription) return statusFilter === 'TRIALING';
        if (statusFilter === 'EXPIRING_SOON') {
          return (
            !t.subscription.isExpired &&
            (t.subscription.effectiveStatus === SubscriptionStatus.TRIALING ||
              t.subscription.effectiveStatus === SubscriptionStatus.ACTIVE) &&
            t.subscription.daysRemaining <= 7
          );
        }
        return t.subscription.effectiveStatus === statusFilter;
      });
    }

    const dir = sortOrder === 'asc' ? 1 : -1;
    mapped.sort((a, b) => {
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name) * dir;
      }
      if (sortBy === 'expiresAt') {
        const aTime = a.subscription ? new Date(a.subscription.expiresAt).getTime() : 0;
        const bTime = b.subscription ? new Date(b.subscription.expiresAt).getTime() : 0;
        return (aTime - bTime) * dir;
      }
      return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir;
    });

    const total = mapped.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const pageItems = mapped.slice((page - 1) * limit, page * limit);

    if (pageItems.length > 0) {
      const tenantIds = pageItems.map((t) => t.id);
      const latestSales = await this.prisma.sale.groupBy({
        by: ['tenantId'],
        where: { tenantId: { in: tenantIds } },
        _max: { createdAt: true },
      });
      const lastSaleMap = new Map(
        latestSales.map((row) => [row.tenantId, row._max.createdAt?.toISOString() ?? null]),
      );
      for (const item of pageItems) {
        item.lastSaleAt = lastSaleMap.get(item.id) ?? null;
      }
    }

    return {
      items: pageItems,
      meta: {
        page,
        limit,
        total,
        totalPages,
      },
    };
  }

  async getTenantDetail(tenantId: string): Promise<AdminTenantDetail> {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * MS_PER_DAY);

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      include: {
        stores: { orderBy: { createdAt: 'asc' } },
        users: {
          orderBy: { createdAt: 'asc' },
          include: {
            userRoles: { include: { role: { select: { name: true } } } },
          },
        },
        subscription: {
          include: {
            plan: true,
            invoices: {
              orderBy: { createdAt: 'desc' },
              take: 25,
            },
          },
        },
        _count: {
          select: {
            stores: true,
            users: true,
            products: true,
            batches: true,
            customers: true,
            sales: true,
          },
        },
      },
    });

    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    const [sales30dAgg, lastSale, auditLogs] = await Promise.all([
      this.prisma.sale.aggregate({
        where: {
          tenantId,
          status: { not: 'VOIDED' },
          createdAt: { gte: thirtyDaysAgo },
        },
        _count: { _all: true },
        _sum: { totalAmount: true },
      }),
      this.prisma.sale.findFirst({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
      this.prisma.platformAuditLog.findMany({
        where: { targetTenantId: tenantId },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ]);

    const subSummary = tenant.subscription
      ? evaluateSubscriptionSummary(tenant.subscription, now)
      : null;

    return {
      id: tenant.id,
      name: tenant.name,
      expiryAlertDays: tenant.expiryAlertDays,
      createdAt: tenant.createdAt.toISOString(),
      updatedAt: tenant.updatedAt.toISOString(),
      usage: {
        stores: tenant._count.stores,
        users: tenant._count.users,
        products: tenant._count.products,
        batches: tenant._count.batches,
        customers: tenant._count.customers,
        salesTotal: tenant._count.sales,
        salesLast30dCount: sales30dAgg._count._all,
        salesLast30dRevenuePkr: Number(sales30dAgg._sum.totalAmount ?? 0),
        lastSaleAt: lastSale?.createdAt.toISOString() ?? null,
      },
      stores: tenant.stores.map((s) => ({
        id: s.id,
        name: s.name,
        address: s.address,
        currency: s.currency,
        isActive: s.isActive,
        createdAt: s.createdAt.toISOString(),
      })),
      users: tenant.users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        isActive: u.isActive,
        isPlatformAdmin: u.isPlatformAdmin,
        roles: u.userRoles.map((ur) => ur.role.name),
        createdAt: u.createdAt.toISOString(),
      })),
      subscription: subSummary,
      invoices: (tenant.subscription?.invoices ?? []).map((inv) => ({
        id: inv.id,
        tenantId: tenant.id,
        tenantName: tenant.name,
        invoiceNumber: inv.invoiceNumber,
        amountPkr: inv.amountMinor / 100,
        currency: inv.currency,
        status: inv.status,
        provider: inv.provider,
        providerTrackerId: inv.providerTrackerId,
        providerPaymentRef: inv.providerPaymentRef,
        periodStart: inv.periodStart.toISOString(),
        periodEnd: inv.periodEnd.toISOString(),
        paidAt: inv.paidAt ? inv.paidAt.toISOString() : null,
        failureReason: inv.failureReason,
        createdAt: inv.createdAt.toISOString(),
      })),
      auditLogs: auditLogs.map((log) => ({
        id: log.id,
        actorUserId: log.actorUserId,
        actorEmail: log.actorEmail,
        action: log.action,
        targetTenantId: log.targetTenantId,
        targetTenantName: tenant.name,
        targetUserId: log.targetUserId,
        reason: log.reason,
        metadata: (log.metadata as Record<string, unknown>) ?? {},
        createdAt: log.createdAt.toISOString(),
      })),
    };
  }

  async extendTrial(tenantId: string, dto: ExtendTrialDto, actor: AuthenticatedUser) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true },
    });
    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    await this.subscriptionService.getOrCreateSubscriptionRecord(tenantId);
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe(
        `SELECT "id" FROM "Subscription" WHERE "tenantId" = $1 FOR UPDATE;`,
        tenantId,
      );
      const existingSub = await tx.subscription.findUnique({
        where: { tenantId },
        include: { plan: true },
      });
      if (!existingSub) {
        throw new NotFoundException('Subscription record not found');
      }

      if (
        existingSub.status === SubscriptionStatus.ACTIVE &&
        existingSub.currentPeriodEnd &&
        existingSub.currentPeriodEnd > now
      ) {
        throw new BadRequestException(
          'Cannot extend trial while a paid subscription is active; use Renew Subscription instead.',
        );
      }

      const baseDate = existingSub.trialEndsAt > now ? existingSub.trialEndsAt : now;
      const newTrialEndsAt = new Date(baseDate);
      newTrialEndsAt.setDate(newTrialEndsAt.getDate() + dto.days);

      const sub = await tx.subscription.update({
        where: { tenantId },
        data: {
          status: SubscriptionStatus.TRIALING,
          trialEndsAt: newTrialEndsAt,
          cancelAtPeriodEnd: false,
          graceEndsAt: null,
        },
        include: { plan: true },
      });

      await tx.platformAuditLog.create({
        data: {
          actorUserId: actor.userId,
          actorEmail: actor.email,
          action: 'SUBSCRIPTION_EXTEND_TRIAL',
          targetTenantId: tenantId,
          reason: dto.reason.trim(),
          metadata: {
            tenantName: tenant.name,
            daysAdded: dto.days,
            previousStatus: existingSub.status,
            previousTrialEndsAt: existingSub.trialEndsAt.toISOString(),
            newTrialEndsAt: newTrialEndsAt.toISOString(),
          },
        },
      });

      return sub;
    });

    await this.cache.invalidateTenantConfig(tenantId, 'subscription');

    return {
      success: true,
      subscription: evaluateSubscriptionSummary(updated, now),
    };
  }

  async renewSubscription(tenantId: string, dto: RenewSubscriptionDto, actor: AuthenticatedUser) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true },
    });
    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    await this.subscriptionService.getOrCreateSubscriptionRecord(tenantId);
    const now = new Date();
    const shouldRecordInvoice = dto.recordManualInvoice ?? true;
    const paymentRef = dto.paymentRef?.trim() || null;

    const { sub, invoiceNumber } = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe(
        `SELECT "id" FROM "Subscription" WHERE "tenantId" = $1 FOR UPDATE;`,
        tenantId,
      );
      const existingSub = await tx.subscription.findUnique({
        where: { tenantId },
        include: { plan: true },
      });
      if (!existingSub) {
        throw new NotFoundException('Subscription record not found');
      }

      const extensionDays = dto.days ?? existingSub.plan.intervalDays ?? STARTER_PLAN.intervalDays;
      const baseDate =
        existingSub.currentPeriodEnd && existingSub.currentPeriodEnd > now
          ? existingSub.currentPeriodEnd
          : existingSub.trialEndsAt > now
            ? existingSub.trialEndsAt
            : now;
      const newPeriodEnd = new Date(baseDate);
      newPeriodEnd.setDate(newPeriodEnd.getDate() + extensionDays);
      const amountMinor =
        dto.amountPkr !== undefined
          ? Math.round(dto.amountPkr * 100)
          : existingSub.plan.priceMinor;

      const updatedSub = await tx.subscription.update({
        where: { tenantId },
        data: {
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: baseDate,
          currentPeriodEnd: newPeriodEnd,
          graceEndsAt: null,
          cancelAtPeriodEnd: false,
        },
        include: { plan: true },
      });

      let createdInvoiceNumber: string | null = null;
      if (shouldRecordInvoice) {
        const suffix = randomBytes(4).toString('hex').toUpperCase();
        createdInvoiceNumber = `INV-${now.getFullYear()}-ADM-${suffix}`;
        await tx.subscriptionInvoice.create({
          data: {
            subscriptionId: existingSub.id,
            tenantId,
            invoiceNumber: createdInvoiceNumber,
            amountMinor,
            currency: existingSub.plan.currency || STARTER_PLAN.currency,
            status: BillingInvoiceStatus.PAID,
            periodStart: baseDate,
            periodEnd: newPeriodEnd,
            provider: 'MANUAL_ADMIN',
            providerPaymentRef: paymentRef,
            paidAt: now,
          },
        });
      }

      await tx.platformAuditLog.create({
        data: {
          actorUserId: actor.userId,
          actorEmail: actor.email,
          action: 'SUBSCRIPTION_RENEW',
          targetTenantId: tenantId,
          reason: dto.reason.trim(),
          metadata: {
            tenantName: tenant.name,
            extensionDays,
            previousStatus: existingSub.status,
            previousPeriodEnd: existingSub.currentPeriodEnd?.toISOString() ?? null,
            newPeriodStart: baseDate.toISOString(),
            newPeriodEnd: newPeriodEnd.toISOString(),
            recordedInvoice: shouldRecordInvoice,
            invoiceNumber: createdInvoiceNumber,
            amountPkr: amountMinor / 100,
            paymentRef,
          },
        },
      });

      return { sub: updatedSub, invoiceNumber: createdInvoiceNumber };
    });

    await this.cache.invalidateTenantConfig(tenantId, 'subscription');

    return {
      success: true,
      invoiceNumber,
      subscription: evaluateSubscriptionSummary(sub, now),
    };
  }

  async updateSubscriptionStatus(
    tenantId: string,
    dto: UpdateSubscriptionStatusDto,
    actor: AuthenticatedUser,
  ) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true },
    });
    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    const existingSub = await this.subscriptionService.getOrCreateSubscriptionRecord(tenantId);
    const now = new Date();

    if (
      dto.status === SubscriptionStatus.ACTIVE &&
      (!existingSub.currentPeriodEnd || existingSub.currentPeriodEnd <= now)
    ) {
      throw new BadRequestException(
        'Cannot set status to ACTIVE without a future billing period. Use Renew Subscription instead.',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const sub = await tx.subscription.update({
        where: { tenantId },
        data: {
          status: dto.status,
          cancelAtPeriodEnd: dto.status === SubscriptionStatus.CANCELED,
          ...(dto.status === SubscriptionStatus.EXPIRED
            ? {
                currentPeriodEnd: now,
                trialEndsAt: existingSub.trialEndsAt > now ? now : existingSub.trialEndsAt,
              }
            : {}),
        },
        include: { plan: true },
      });

      await tx.platformAuditLog.create({
        data: {
          actorUserId: actor.userId,
          actorEmail: actor.email,
          action: 'SUBSCRIPTION_UPDATE_STATUS',
          targetTenantId: tenantId,
          reason: dto.reason.trim(),
          metadata: {
            tenantName: tenant.name,
            previousStatus: existingSub.status,
            newStatus: dto.status,
          },
        },
      });

      return sub;
    });

    await this.cache.invalidateTenantConfig(tenantId, 'subscription');

    return {
      success: true,
      subscription: evaluateSubscriptionSummary(updated, now),
    };
  }

  async listUsers(query: ListUsersQueryDto): Promise<AdminPaginatedResponse<AdminUserSummary>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim();

    const where: Prisma.UserWhereInput = {
      ...(query.tenantId ? { tenantId: query.tenantId } : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.isPlatformAdmin !== undefined ? { isPlatformAdmin: query.isPlatformAdmin } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
              { tenant: { name: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [total, users] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          tenant: { select: { name: true } },
          userRoles: { include: { role: { select: { name: true } } } },
        },
      }),
    ]);

    return {
      items: users.map((u) => ({
        id: u.id,
        tenantId: u.tenantId,
        tenantName: u.tenant.name,
        name: u.name,
        email: u.email,
        phone: u.phone,
        isActive: u.isActive,
        isPlatformAdmin: u.isPlatformAdmin,
        roles: u.userRoles.map((ur) => ur.role.name),
        createdAt: u.createdAt.toISOString(),
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async updateUserStatus(userId: string, dto: UpdateUserStatusDto, actor: AuthenticatedUser) {
    if (dto.isActive === undefined && !dto.revokeSessions) {
      throw new BadRequestException('Provide isActive or revokeSessions=true');
    }

    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { tenant: { select: { name: true } } },
    });

    if (!target) {
      throw new NotFoundException('User not found');
    }

    if (target.id === actor.userId && dto.isActive === false) {
      throw new BadRequestException('You cannot deactivate your own founder account');
    }

    const isActiveChanging = dto.isActive !== undefined && dto.isActive !== target.isActive;
    if (!isActiveChanging && !dto.revokeSessions) {
      throw new BadRequestException('No status change or session revocation requested');
    }

    const previousTokenVersion = target.tokenVersion;
    const shouldBumpTokenVersion = dto.revokeSessions === true || dto.isActive === false;
    const action = isActiveChanging ? 'USER_TOGGLE_ACTIVE' : 'USER_REVOKE_SESSIONS';

    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: userId },
        data: {
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          ...(shouldBumpTokenVersion
            ? {
                tokenVersion: { increment: 1 },
                refreshTokenHash: null,
              }
            : {}),
        },
      });

      await tx.platformAuditLog.create({
        data: {
          actorUserId: actor.userId,
          actorEmail: actor.email,
          action,
          targetTenantId: target.tenantId,
          targetUserId: target.id,
          reason: dto.reason.trim(),
          metadata: {
            tenantName: target.tenant.name,
            targetEmail: target.email,
            previousIsActive: target.isActive,
            newIsActive: user.isActive,
            sessionsRevoked: shouldBumpTokenVersion,
          },
        },
      });

      return user;
    });

    if (shouldBumpTokenVersion) {
      await this.cache.del(`auth:session:${target.id}:v${previousTokenVersion}`);
    }

    return {
      success: true,
      user: {
        id: updated.id,
        isActive: updated.isActive,
        tokenVersion: updated.tokenVersion,
      },
    };
  }

  async listInvoices(
    query: ListInvoicesQueryDto,
  ): Promise<AdminPaginatedResponse<AdminInvoiceSummary>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim();

    const where: Prisma.SubscriptionInvoiceWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(search
        ? {
            OR: [
              { invoiceNumber: { contains: search, mode: 'insensitive' } },
              { providerPaymentRef: { contains: search, mode: 'insensitive' } },
              { providerTrackerId: { contains: search, mode: 'insensitive' } },
              {
                subscription: {
                  tenant: { name: { contains: search, mode: 'insensitive' } },
                },
              },
            ],
          }
        : {}),
    };

    const [total, invoices] = await Promise.all([
      this.prisma.subscriptionInvoice.count({ where }),
      this.prisma.subscriptionInvoice.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          subscription: {
            select: {
              tenant: { select: { name: true } },
            },
          },
        },
      }),
    ]);

    return {
      items: invoices.map((inv) => ({
        id: inv.id,
        tenantId: inv.tenantId,
        tenantName: inv.subscription.tenant.name,
        invoiceNumber: inv.invoiceNumber,
        amountPkr: inv.amountMinor / 100,
        currency: inv.currency,
        status: inv.status,
        provider: inv.provider,
        providerTrackerId: inv.providerTrackerId,
        providerPaymentRef: inv.providerPaymentRef,
        periodStart: inv.periodStart.toISOString(),
        periodEnd: inv.periodEnd.toISOString(),
        paidAt: inv.paidAt ? inv.paidAt.toISOString() : null,
        failureReason: inv.failureReason,
        createdAt: inv.createdAt.toISOString(),
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async listWebhookEvents(
    query: ListWebhooksQueryDto,
  ): Promise<AdminPaginatedResponse<AdminWebhookEventSummary>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.BillingWebhookEventWhereInput = query.onlyErrors
      ? { error: { not: null } }
      : {};

    const [total, events] = await Promise.all([
      this.prisma.billingWebhookEvent.count({ where }),
      this.prisma.billingWebhookEvent.findMany({
        where,
        orderBy: { receivedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      items: events.map((ev) => ({
        id: ev.id,
        provider: ev.provider,
        type: ev.type,
        payload: ev.payload,
        processedAt: ev.processedAt ? ev.processedAt.toISOString() : null,
        error: ev.error,
        receivedAt: ev.receivedAt.toISOString(),
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getSystemHealth(): Promise<AdminSystemHealthResponse> {
    let baseHealth: HealthCheckResult;
    try {
      baseHealth = await this.healthService.checkHealth();
    } catch (err) {
      if (err instanceof ServiceUnavailableException) {
        baseHealth = err.getResponse() as HealthCheckResult;
      } else {
        baseHealth = {
          status: 'degraded',
          service: 'dispenco-api',
          timestamp: new Date().toISOString(),
          uptime: Math.floor(process.uptime()),
          database: { status: 'disconnected' },
          redis: { status: 'disconnected' },
        };
      }
    }

    const [queues, meilisearch] = await Promise.all([
      this.jobsService.getQueueStats(),
      this.searchService.getHealthStatus(),
    ]);

    const mem = process.memoryUsage();
    const toMb = (bytes: number) => Math.round((bytes / (1024 * 1024)) * 10) / 10;

    return {
      status:
        baseHealth.database.status === 'connected' && baseHealth.redis.status === 'connected'
          ? 'ok'
          : 'degraded',
      service: baseHealth.service,
      timestamp: new Date().toISOString(),
      uptimeSeconds: baseHealth.uptime,
      nodeVersion: process.version,
      memoryMb: {
        rss: toMb(mem.rss),
        heapUsed: toMb(mem.heapUsed),
        heapTotal: toMb(mem.heapTotal),
      },
      database: baseHealth.database,
      redis: baseHealth.redis,
      meilisearch,
      queues,
    };
  }

  async listAuditLogs(
    query: ListAuditLogsQueryDto,
  ): Promise<AdminPaginatedResponse<PlatformAuditLogEntry>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;

    const where: Prisma.PlatformAuditLogWhereInput = {
      ...(query.action ? { action: query.action } : {}),
      ...(query.targetTenantId ? { targetTenantId: query.targetTenantId } : {}),
    };

    const [total, logs] = await Promise.all([
      this.prisma.platformAuditLog.count({ where }),
      this.prisma.platformAuditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const tenantIds = [
      ...new Set(logs.map((l) => l.targetTenantId).filter((id): id is string => Boolean(id))),
    ];
    const tenants = tenantIds.length
      ? await this.prisma.tenant.findMany({
          where: { id: { in: tenantIds } },
          select: { id: true, name: true },
        })
      : [];
    const tenantNameMap = new Map(tenants.map((t) => [t.id, t.name]));

    return {
      items: logs.map((log) => ({
        id: log.id,
        actorUserId: log.actorUserId,
        actorEmail: log.actorEmail,
        action: log.action,
        targetTenantId: log.targetTenantId,
        targetTenantName: log.targetTenantId ? (tenantNameMap.get(log.targetTenantId) ?? null) : null,
        targetUserId: log.targetUserId,
        reason: log.reason,
        metadata: (log.metadata as Record<string, unknown>) ?? {},
        createdAt: log.createdAt.toISOString(),
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async retryFailedQueueJobs(queueName: string, reason: string, actor: AuthenticatedUser) {
    let retriedCount: number;
    try {
      retriedCount = await this.jobsService.retryFailedJobs(queueName);
    } catch (err: any) {
      throw new BadRequestException(err?.message || 'Unable to retry failed queue jobs');
    }

    await this.prisma.platformAuditLog.create({
      data: {
        actorUserId: actor.userId,
        actorEmail: actor.email,
        action: 'SYSTEM_RETRY_FAILED_JOBS',
        reason: reason.trim(),
        metadata: { queueName, retriedCount },
      },
    });

    return { success: true, queueName, retriedCount };
  }

  async cleanFailedQueueJobs(queueName: string, reason: string, actor: AuthenticatedUser) {
    let removedCount: number;
    try {
      removedCount = await this.jobsService.cleanFailedJobs(queueName);
    } catch (err: any) {
      throw new BadRequestException(err?.message || 'Unable to clean failed queue jobs');
    }

    await this.prisma.platformAuditLog.create({
      data: {
        actorUserId: actor.userId,
        actorEmail: actor.email,
        action: 'SYSTEM_CLEAN_FAILED_JOBS',
        reason: reason.trim(),
        metadata: { queueName, removedCount },
      },
    });

    return { success: true, queueName, removedCount };
  }

  async triggerSystemScan(
    scanType: 'low-stock' | 'expiry' | 'anomalies' | 'search-sync',
    reason: string,
    actor: AuthenticatedUser,
  ) {
    let details: Record<string, unknown>;
    switch (scanType) {
      case 'low-stock': {
        const job = await this.jobsService.triggerLowStockScan();
        details = { jobId: job.id };
        break;
      }
      case 'expiry': {
        const job = await this.jobsService.triggerExpiryScan();
        details = { jobId: job.id };
        break;
      }
      case 'anomalies': {
        const job = await this.jobsService.triggerAnomalyScan();
        details = { jobId: job.id };
        break;
      }
      case 'search-sync': {
        const result = (await this.searchService.syncAllProducts()) as {
          success?: boolean;
          message?: string;
          [key: string]: unknown;
        };
        if (!result?.success) {
          throw new ServiceUnavailableException(result?.message || 'Meilisearch sync failed');
        }
        details = { ...result };
        break;
      }
      default:
        throw new BadRequestException(`Unsupported scan type: ${scanType}`);
    }

    await this.prisma.platformAuditLog.create({
      data: {
        actorUserId: actor.userId,
        actorEmail: actor.email,
        action: 'SYSTEM_TRIGGER_SCAN',
        reason: reason.trim(),
        metadata: { scanType, ...details },
      },
    });

    return { success: true, scanType, details };
  }
}
