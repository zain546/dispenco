#!/usr/bin/env node
/**
 * Safely grant or revoke platform admin privileges on a single Dispenco user.
 *
 * Usage:
 *   node scripts/grant-platform-admin.cjs --email founder@dispenco.com
 *   node scripts/grant-platform-admin.cjs --email founder@dispenco.com --tenantId <uuid>
 *   node scripts/grant-platform-admin.cjs --email founder@dispenco.com --revoke
 */
require('dotenv/config');
const { Pool } = require('pg');
const { PrismaPg } = require('@prisma/adapter-pg');
const { PrismaClient } = require('@prisma/client');

function parseArgs(argv) {
  const args = { email: null, tenantId: null, revoke: false };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--email' && argv[i + 1]) {
      args.email = argv[++i].trim().toLowerCase();
    } else if (token === '--tenantId' && argv[i + 1]) {
      args.tenantId = argv[++i].trim();
    } else if (token === '--revoke') {
      args.revoke = true;
    }
  }
  return args;
}

async function main() {
  const { email, tenantId, revoke } = parseArgs(process.argv.slice(2));
  if (!email) {
    console.error('Error: --email <address> is required.');
    process.exit(1);
  }
  if (!process.env.DATABASE_URL) {
    console.error('Error: DATABASE_URL environment variable is not set.');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    const matches = await prisma.user.findMany({
      where: {
        email: { equals: email, mode: 'insensitive' },
        ...(tenantId ? { tenantId } : {}),
      },
      include: { tenant: { select: { id: true, name: true } } },
    });

    if (matches.length === 0) {
      console.error(`No user found for email "${email}"${tenantId ? ` in tenant ${tenantId}` : ''}.`);
      process.exit(1);
    }

    if (matches.length > 1) {
      console.error(`Multiple users share email "${email}". Re-run with --tenantId <id>:`);
      for (const u of matches) {
        console.error(`  - userId=${u.id} tenantId=${u.tenantId} tenant="${u.tenant.name}"`);
      }
      process.exit(1);
    }

    const target = matches[0];
    const previousTokenVersion = target.tokenVersion;
    const nextValue = !revoke;

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: {
        isPlatformAdmin: nextValue,
        tokenVersion: { increment: 1 },
      },
    });

    if (process.env.REDIS_URL) {
      let redis;
      try {
        const Redis = require('ioredis');
        redis = new Redis(process.env.REDIS_URL, {
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
          connectTimeout: 2000,
        });
        await redis.del(`auth:session:${target.id}:v${previousTokenVersion}`);
      } catch {
        // Best-effort cache eviction; JwtStrategy also verifies DB tokenVersion.
      } finally {
        if (redis) {
          await redis.quit().catch(() => {});
        }
      }
    }

    console.log(
      `${nextValue ? 'Granted' : 'Revoked'} platform admin on user ${updated.email} (userId=${updated.id}, tenant="${target.tenant.name}", tokenVersion=${updated.tokenVersion}).`,
    );
    if (nextValue) {
      console.log(
        `Reminder: ensure PLATFORM_ADMIN_EMAILS includes "${updated.email.toLowerCase()}" in your API .env and sign in again to refresh your session.`,
      );
    }
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Failed to update platform admin flag:', err);
  process.exit(1);
});
