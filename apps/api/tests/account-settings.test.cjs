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
const bcrypt = require('bcryptjs');
const { BadRequestException, UnauthorizedException } = require('@nestjs/common');
const { JwtService } = require('@nestjs/jwt');
const { ConfigService } = require('@nestjs/config');
const { AuthService } = require('../src/modules/auth/auth.service.ts');

const accessSecret = 'test-access-secret-at-least-thirty-two-characters';
const refreshSecret = 'different-test-refresh-secret-thirty-two-characters';

function makeAuthHarness(initialHash) {
  const userRecord = {
    id: 'user-1',
    tenantId: 'tenant-1',
    email: 'owner@pharmacy.pk',
    name: 'Zain',
    phone: '03001112222',
    passwordHash: initialHash,
    refreshTokenHash: 'old-hash',
    tokenVersion: 3,
    isActive: true,
    isPlatformAdmin: false,
    tenant: { stores: [{ id: 'store-1', name: 'Al-Shifa' }] },
    userRoles: [
      {
        role: {
          name: 'Owner',
          tenantId: 'tenant-1',
          rolePermissions: [{ permission: { name: 'settings:manage' } }],
        },
      },
    ],
  };

  const clearedPatterns = [];
  const cookiesSet = [];

  const matchesWhere = (where) => {
    if (where.id !== undefined && where.id !== userRecord.id) return false;
    if (where.tenantId !== undefined && where.tenantId !== userRecord.tenantId) return false;
    if (where.isActive !== undefined && where.isActive !== userRecord.isActive) return false;
    if (where.tokenVersion !== undefined && where.tokenVersion !== userRecord.tokenVersion) return false;
    if (where.passwordHash !== undefined && where.passwordHash !== userRecord.passwordHash) return false;
    return true;
  };

  const prisma = {
    user: {
      findUnique: async ({ where }) => (matchesWhere(where) ? { ...userRecord } : null),
      findFirst: async ({ where }) => (matchesWhere(where) ? { ...userRecord } : null),
      updateMany: async ({ where, data }) => {
        if (!matchesWhere(where)) return { count: 0 };
        if (data.name !== undefined) userRecord.name = data.name;
        if (data.phone !== undefined) userRecord.phone = data.phone;
        if (data.passwordHash !== undefined) userRecord.passwordHash = data.passwordHash;
        if (data.refreshTokenHash !== undefined) userRecord.refreshTokenHash = data.refreshTokenHash;
        if (data.tokenVersion?.increment) userRecord.tokenVersion += data.tokenVersion.increment;
        return { count: 1 };
      },
      update: async ({ where, data }) => {
        assert.equal(where.id, userRecord.id);
        if (data.name !== undefined) userRecord.name = data.name;
        if (data.phone !== undefined) userRecord.phone = data.phone;
        if (data.passwordHash !== undefined) userRecord.passwordHash = data.passwordHash;
        if (data.refreshTokenHash !== undefined) userRecord.refreshTokenHash = data.refreshTokenHash;
        if (data.tokenVersion?.increment) userRecord.tokenVersion += data.tokenVersion.increment;
        return { ...userRecord };
      },
    },
  };

  const cache = {
    delByPattern: async (pattern) => {
      clearedPatterns.push(pattern);
      return 1;
    },
  };

  const jwtService = new JwtService({ secret: accessSecret });
  const configService = new ConfigService({
    JWT_SECRET: accessSecret,
    REFRESH_TOKEN_SECRET: refreshSecret,
  });

  const res = {
    cookie: (name, value) => {
      cookiesSet.push({ name, value });
    },
  };

  const service = new AuthService(prisma, jwtService, configService, cache);
  const actor = {
    id: userRecord.id,
    userId: userRecord.id,
    email: userRecord.email,
    name: userRecord.name,
    tenantId: userRecord.tenantId,
    tokenVersion: userRecord.tokenVersion,
  };

  return { service, userRecord, clearedPatterns, cookiesSet, res, actor, jwtService };
}

test('AuthService.updateProfile updates own name/phone and invalidates session cache', async () => {
  const hash = await bcrypt.hash('OldPassword123', 4);
  const { service, userRecord, clearedPatterns, actor } = makeAuthHarness(hash);

  await assert.rejects(() => service.updateProfile(actor, {}), BadRequestException);

  const res = await service.updateProfile(actor, { name: 'Zain Ali', phone: '03186942546' });
  assert.equal(res.success, true);
  assert.equal(res.user.name, 'Zain Ali');
  assert.equal(res.user.phone, '03186942546');
  assert.equal(userRecord.name, 'Zain Ali');
  assert.deepEqual(clearedPatterns, ['auth:session:user-1:*']);
});

test('AuthService.changePassword validates current password, bumps tokenVersion, and rotates cookies', async () => {
  const hash = await bcrypt.hash('OldPassword123', 4);
  const { service, userRecord, clearedPatterns, cookiesSet, res, actor, jwtService } =
    makeAuthHarness(hash);

  await assert.rejects(
    () =>
      service.changePassword(
        actor,
        { currentPassword: 'WrongPassword', newPassword: 'NewPassword456' },
        res,
      ),
    BadRequestException,
  );

  await assert.rejects(
    () =>
      service.changePassword(
        actor,
        { currentPassword: 'OldPassword123', newPassword: 'OldPassword123' },
        res,
      ),
    BadRequestException,
  );

  const result = await service.changePassword(
    actor,
    { currentPassword: 'OldPassword123', newPassword: 'NewPassword456' },
    res,
  );

  assert.equal(result.success, true);
  assert.equal(userRecord.tokenVersion, 4);
  assert.equal(userRecord.refreshTokenHash, null);
  assert.equal(await bcrypt.compare('NewPassword456', userRecord.passwordHash), true);
  assert.deepEqual(clearedPatterns, ['auth:session:user-1:*']);
  assert.equal(cookiesSet.length, 2);

  const decoded = jwtService.verify(result.accessToken, { secret: accessSecret });
  assert.equal(decoded.tokenVersion, 4);
});

test('AuthService.revokeOtherSessions bumps tokenVersion and re-issues current session cookies', async () => {
  const hash = await bcrypt.hash('OldPassword123', 4);
  const { service, userRecord, clearedPatterns, cookiesSet, res, actor, jwtService } =
    makeAuthHarness(hash);

  const result = await service.revokeOtherSessions(actor, res);
  assert.equal(result.success, true);
  assert.equal(userRecord.tokenVersion, 4);
  assert.equal(userRecord.refreshTokenHash, null);
  assert.deepEqual(clearedPatterns, ['auth:session:user-1:*']);
  assert.equal(cookiesSet.length, 2);

  const decoded = jwtService.verify(result.accessToken, { secret: accessSecret });
  assert.equal(decoded.tokenVersion, 4);
});

test('AuthService rejects stale tokenVersion on revokeOtherSessions and changePassword (TOCTOU protection)', async () => {
  const hash = await bcrypt.hash('OldPassword123', 4);
  const { service, userRecord, cookiesSet, res, actor } = makeAuthHarness(hash);

  const staleActor = { ...actor, tokenVersion: userRecord.tokenVersion - 1 };

  await assert.rejects(() => service.revokeOtherSessions(staleActor, res), UnauthorizedException);
  await assert.rejects(
    () =>
      service.changePassword(
        staleActor,
        { currentPassword: 'OldPassword123', newPassword: 'NewPassword456' },
        res,
      ),
    UnauthorizedException,
  );

  assert.equal(userRecord.tokenVersion, 3);
  assert.equal(cookiesSet.length, 0);
});
