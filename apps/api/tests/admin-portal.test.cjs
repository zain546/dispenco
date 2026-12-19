const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) =>
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        experimentalDecorators: true,
        emitDecoratorMetadata: true,
        esModuleInterop: true,
      },
      fileName: filename,
    }).outputText,
    filename,
  );
require('reflect-metadata');

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ForbiddenException, UnauthorizedException, BadRequestException, ServiceUnavailableException } = require('@nestjs/common');
const { ConfigService } = require('@nestjs/config');
const { PlatformAdminGuard, parsePlatformAdminEmails } = require('../src/modules/admin/guards/platform-admin.guard.ts');
const { AdminService, evaluateSubscriptionSummary } = require('../src/modules/admin/admin.service.ts');

function mockExecContext(user) {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  };
}

test('parsePlatformAdminEmails trims, lowercases, and filters blanks', () => {
  assert.deepEqual(
    parsePlatformAdminEmails(' Founder@Dispenco.com , , OPS@dispenco.com '),
    ['founder@dispenco.com', 'ops@dispenco.com'],
  );
  assert.deepEqual(parsePlatformAdminEmails(''), []);
  assert.deepEqual(parsePlatformAdminEmails(undefined), []);
});

test('PlatformAdminGuard enforces double-lock (DB flag + production email allowlist)', async () => {
  const usersById = new Map([
    ['owner-1', { id: 'owner-1', email: 'owner@pharmacy.pk', isActive: true, isPlatformAdmin: false, tokenVersion: 1 }],
    ['inactive-admin', { id: 'inactive-admin', email: 'founder@dispenco.com', isActive: false, isPlatformAdmin: true, tokenVersion: 1 }],
    ['wrong-email-admin', { id: 'wrong-email-admin', email: 'other@dispenco.com', isActive: true, isPlatformAdmin: true, tokenVersion: 1 }],
    ['founder-1', { id: 'founder-1', email: 'Founder@Dispenco.com', isActive: true, isPlatformAdmin: true, tokenVersion: 2 }],
  ]);

  const prisma = {
    user: {
      findUnique: async ({ where }) => usersById.get(where.id) ?? null,
    },
  };

  // Production with configured allowlist
  const prodGuard = new PlatformAdminGuard(
    prisma,
    new ConfigService({
      NODE_ENV: 'production',
      PLATFORM_ADMIN_EMAILS: 'founder@dispenco.com',
    }),
  );

  await assert.rejects(() => prodGuard.canActivate(mockExecContext(undefined)), UnauthorizedException);
  await assert.rejects(() => prodGuard.canActivate(mockExecContext({ userId: 'owner-1' })), ForbiddenException);
  await assert.rejects(() => prodGuard.canActivate(mockExecContext({ userId: 'inactive-admin' })), ForbiddenException);
  await assert.rejects(() => prodGuard.canActivate(mockExecContext({ userId: 'wrong-email-admin' })), ForbiddenException);
  await assert.rejects(
    () => prodGuard.canActivate(mockExecContext({ userId: 'founder-1', tokenVersion: 1 })),
    UnauthorizedException,
  );
  assert.equal(await prodGuard.canActivate(mockExecContext({ userId: 'founder-1', tokenVersion: 2 })), true);

  // Production fail-closed when PLATFORM_ADMIN_EMAILS is unset
  const prodUnconfiguredGuard = new PlatformAdminGuard(
    prisma,
    new ConfigService({ NODE_ENV: 'production', PLATFORM_ADMIN_EMAILS: '' }),
  );
  await assert.rejects(
    () => prodUnconfiguredGuard.canActivate(mockExecContext({ userId: 'founder-1' })),
    ForbiddenException,
  );
});

test('evaluateSubscriptionSummary detects expired trial accurately', () => {
  const now = new Date('2026-12-15T12:00:00Z');
  const expiredSub = {
    id: 'sub-1',
    status: 'TRIALING',
    trialEndsAt: new Date('2026-12-10T12:00:00Z'),
    currentPeriodStart: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    plan: { code: 'STANDARD_MONTHLY', name: 'Starter', priceMinor: 150000 },
  };
  const result = evaluateSubscriptionSummary(expiredSub, now);
  assert.equal(result.effectiveStatus, 'EXPIRED');
  assert.equal(result.isExpired, true);
  assert.equal(result.daysRemaining, 0);
});

test('AdminService extendTrial, renewSubscription, and updateUserStatus write audit logs and bust cache', async () => {
  const auditLogs = [];
  const invoices = [];
  const invalidatedTenants = [];
  const deletedCacheKeys = [];

  const subRecord = {
    id: 'sub-1',
    tenantId: 'tenant-1',
    status: 'TRIALING',
    trialEndsAt: new Date(Date.now() - 2 * 86_400_000),
    currentPeriodStart: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    plan: { code: 'STANDARD_MONTHLY', name: 'Starter', priceMinor: 150000, currency: 'PKR', intervalDays: 30 },
  };

  const targetUser = {
    id: 'staff-1',
    tenantId: 'tenant-1',
    email: 'staff@pharmacy.pk',
    isActive: true,
    tokenVersion: 3,
    tenant: { name: 'Al-Shifa Pharmacy' },
  };

  const tx = {
    $queryRawUnsafe: async () => [],
    subscription: {
      findUnique: async () => ({ ...subRecord, plan: subRecord.plan }),
      update: async ({ data }) => {
        Object.assign(subRecord, data);
        return { ...subRecord, plan: subRecord.plan };
      },
    },
    subscriptionInvoice: {
      create: async ({ data }) => {
        invoices.push(data);
        return data;
      },
    },
    user: {
      update: async ({ data }) => {
        if (data.isActive !== undefined) targetUser.isActive = data.isActive;
        if (data.tokenVersion?.increment) targetUser.tokenVersion += data.tokenVersion.increment;
        return targetUser;
      },
    },
    platformAuditLog: {
      create: async ({ data }) => {
        auditLogs.push(data);
        return data;
      },
    },
  };

  const prisma = {
    tenant: {
      findUnique: async ({ where }) =>
        where.id === 'tenant-1' ? { id: 'tenant-1', name: 'Al-Shifa Pharmacy' } : null,
    },
    user: {
      findUnique: async ({ where }) => (where.id === 'staff-1' ? targetUser : null),
    },
    $transaction: async (fn) => fn(tx),
  };

  const cache = {
    invalidateTenantConfig: async (tenantId, domain) => {
      invalidatedTenants.push({ tenantId, domain });
    },
    del: async (key) => {
      deletedCacheKeys.push(key);
    },
  };

  const subscriptionService = {
    getOrCreateSubscriptionRecord: async () => subRecord,
  };

  const service = new AdminService(prisma, cache, subscriptionService, {}, {}, {});
  const actor = { userId: 'founder-1', email: 'founder@dispenco.com' };

  // 1. Extend trial
  const extRes = await service.extendTrial('tenant-1', { days: 14, reason: 'Onboarding support' }, actor);
  assert.equal(extRes.success, true);
  assert.equal(extRes.subscription.effectiveStatus, 'TRIALING');
  assert.ok(extRes.subscription.daysRemaining >= 13);
  assert.equal(invalidatedTenants.length, 1);
  assert.equal(auditLogs[0].action, 'SUBSCRIPTION_EXTEND_TRIAL');

  // 2. Renew subscription with manual JazzCash invoice
  const renewRes = await service.renewSubscription(
    'tenant-1',
    { days: 30, recordManualInvoice: true, amountPkr: 1500, paymentRef: 'JC-998877', reason: 'Paid via JazzCash' },
    actor,
  );
  assert.equal(renewRes.success, true);
  assert.equal(renewRes.subscription.effectiveStatus, 'ACTIVE');
  assert.equal(invoices.length, 1);
  assert.equal(invoices[0].provider, 'MANUAL_ADMIN');
  assert.equal(invoices[0].providerPaymentRef, 'JC-998877');
  assert.equal(invoices[0].amountMinor, 150000);
  assert.equal(auditLogs[1].action, 'SUBSCRIPTION_RENEW');

  // 2b. Reject extendTrial while paid subscription is ACTIVE
  await assert.rejects(
    () => service.extendTrial('tenant-1', { days: 7, reason: 'Try override paid' }, actor),
    BadRequestException,
  );

  // 3. Reject setting ACTIVE on an expired subscription without renewing
  subRecord.currentPeriodEnd = new Date(Date.now() - 86_400_000);
  await assert.rejects(
    () => service.updateSubscriptionStatus('tenant-1', { status: 'ACTIVE', reason: 'Bad override' }, actor),
    BadRequestException,
  );

  // 4. Reject self-deactivation
  await assert.rejects(
    () =>
      service.updateUserStatus(
        'staff-1',
        { isActive: false, reason: 'Self lock test' },
        { userId: 'staff-1', email: 'staff@pharmacy.pk' },
      ),
    BadRequestException,
  );

  // 5. Deactivate staff user + immediate Redis session eviction
  const userRes = await service.updateUserStatus(
    'staff-1',
    { isActive: false, revokeSessions: true, reason: 'Compromised credentials' },
    actor,
  );
  assert.equal(userRes.user.isActive, false);
  assert.equal(userRes.user.tokenVersion, 4);
  assert.deepEqual(deletedCacheKeys, ['auth:session:staff-1:v3']);
  assert.equal(auditLogs[2].action, 'USER_TOGGLE_ACTIVE');
});

test('web auth-policy blocks regular tenant Owners from /admin and allows platform admins', () => {
  const { canAccessPage, isProtectedPath } = require('../../web/src/lib/auth-policy.ts');
  assert.equal(isProtectedPath('/admin'), true);
  assert.equal(isProtectedPath('/admin/tenants'), true);
  assert.equal(canAccessPage('/admin', { role: 'Owner', permissions: ['settings:manage'] }), false);
  assert.equal(canAccessPage('/admin/tenants', { role: 'Owner', isPlatformAdmin: false }), false);
  assert.equal(canAccessPage('/admin', { role: 'Staff', isPlatformAdmin: true }), true);
  assert.equal(canAccessPage('/admin/system', { role: 'Owner', isPlatformAdmin: true }), true);
  assert.equal(canAccessPage('/dashboard', { role: 'Owner', isPlatformAdmin: false }), true);
});

test('AdminService system maintenance actions trigger jobs/search-sync and record audit logs', async () => {
  const auditLogs = [];
  let syncCalled = false;

  const prisma = {
    platformAuditLog: {
      create: async ({ data }) => {
        auditLogs.push(data);
        return data;
      },
    },
  };

  const jobsService = {
    retryFailedJobs: async (q) => {
      if (q !== 'scheduler') throw new Error(`Unknown queue: ${q}`);
      return 2;
    },
    cleanFailedJobs: async (q) => {
      if (q !== 'scheduler') throw new Error(`Unknown queue: ${q}`);
      return 2;
    },
    triggerLowStockScan: async () => ({ id: 'job-ls-1' }),
    triggerExpiryScan: async () => ({ id: 'job-ex-1' }),
    triggerAnomalyScan: async () => ({ id: 'job-an-1' }),
  };

  const searchService = {
    syncAllProducts: async () => {
      syncCalled = true;
      return { success: true, count: 42 };
    },
  };

  const service = new AdminService(prisma, {}, {}, {}, jobsService, searchService);
  const actor = { userId: 'founder-1', email: 'founder@dispenco.com' };

  const retryRes = await service.retryFailedQueueJobs('scheduler', 'Retry after Redis restart', actor);
  assert.equal(retryRes.retriedCount, 2);
  assert.equal(auditLogs[0].action, 'SYSTEM_RETRY_FAILED_JOBS');

  const cleanRes = await service.cleanFailedQueueJobs('scheduler', 'Clear stale failed jobs', actor);
  assert.equal(cleanRes.removedCount, 2);
  assert.equal(auditLogs[1].action, 'SYSTEM_CLEAN_FAILED_JOBS');

  const scanRes = await service.triggerSystemScan('search-sync', 'Full Meilisearch sync', actor);
  assert.equal(syncCalled, true);
  assert.equal(scanRes.details.count, 42);
  assert.equal(auditLogs[2].action, 'SYSTEM_TRIGGER_SCAN');

  await assert.rejects(
    () => service.retryFailedQueueJobs('unknown-queue', 'Invalid queue test', actor),
    BadRequestException,
  );

  const failingSearchService = {
    syncAllProducts: async () => ({ success: false, message: 'Meilisearch down' }),
  };
  const failingAdminService = new AdminService(prisma, {}, {}, {}, jobsService, failingSearchService);
  await assert.rejects(
    () => failingAdminService.triggerSystemScan('search-sync', 'Retry sync', actor),
    ServiceUnavailableException,
  );
});
