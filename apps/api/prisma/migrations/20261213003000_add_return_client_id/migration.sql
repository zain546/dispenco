-- AlterTable
ALTER TABLE "Return" ADD COLUMN IF NOT EXISTS "clientReturnId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Return_tenantId_clientReturnId_key" ON "Return"("tenantId", "clientReturnId");
