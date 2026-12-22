-- Add branch scoping (storeId) to TaxRate as the single source of truth for per-branch tax rules.

-- 1. Add nullable storeId column
ALTER TABLE "TaxRate" ADD COLUMN "storeId" TEXT;

-- 2. Backfill existing tenant-level tax rates to each tenant's primary branch (active earliest store)
UPDATE "TaxRate" tr
SET "storeId" = (
  SELECT s."id"
  FROM "Store" s
  WHERE s."tenantId" = tr."tenantId"
  ORDER BY s."isActive" DESC, s."createdAt" ASC
  LIMIT 1
)
WHERE tr."storeId" IS NULL;

-- 3. Guard against any orphan tax rates for tenants without stores
DELETE FROM "TaxRate" WHERE "storeId" IS NULL;

-- 4. Enforce NOT NULL and foreign key constraint
ALTER TABLE "TaxRate" ALTER COLUMN "storeId" SET NOT NULL;

ALTER TABLE "TaxRate"
  ADD CONSTRAINT "TaxRate_storeId_fkey"
  FOREIGN KEY ("storeId") REFERENCES "Store"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- 5. Replace tenant-wide unique/index constraints with branch-scoped equivalents
DROP INDEX IF EXISTS "TaxRate_tenantId_code_key";
DROP INDEX IF EXISTS "TaxRate_tenantId_idx";

CREATE UNIQUE INDEX "TaxRate_tenantId_storeId_code_key" ON "TaxRate"("tenantId", "storeId", "code");
CREATE INDEX "TaxRate_tenantId_storeId_idx" ON "TaxRate"("tenantId", "storeId");
