import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisCacheService } from '../cache/redis-cache.service';
import { CreateTaxRateDto } from './dtos/create-tax-rate.dto';
import { UpdateTaxRateDto } from './dtos/update-tax-rate.dto';

@Injectable()
export class TaxRatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: RedisCacheService,
  ) {}

  private async resolveStoreId(tenantId: string, storeId?: string): Promise<string> {
    const trimmed = storeId?.trim();
    if (trimmed && trimmed.toUpperCase() !== 'ALL') {
      const store = await this.prisma.store.findFirst({
        where: { id: trimmed, tenantId },
        select: { id: true },
      });
      if (!store) {
        throw new NotFoundException(`Store with ID '${trimmed}' not found.`);
      }
      return store.id;
    }

    const fallbackStore = await this.prisma.store.findFirst({
      where: { tenantId },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
      select: { id: true },
    });

    if (!fallbackStore) {
      throw new NotFoundException('No store found for this organization.');
    }

    return fallbackStore.id;
  }

  async create(tenantId: string, dto: CreateTaxRateDto) {
    const targetStoreId = await this.resolveStoreId(tenantId, dto.storeId);
    const normalizedCode = dto.code.toUpperCase().trim();
    const existing = await this.prisma.taxRate.findUnique({
      where: {
        tenantId_storeId_code: {
          tenantId,
          storeId: targetStoreId,
          code: normalizedCode,
        },
      },
    });

    if (existing) {
      throw new ConflictException(`Tax rate code '${normalizedCode}' already exists for this branch.`);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.$queryRawUnsafe(
          `SELECT id FROM "Store" WHERE id = $1 AND "tenantId" = $2 FOR UPDATE`,
          targetStoreId,
          tenantId,
        );
        await tx.taxRate.updateMany({
          where: { tenantId, storeId: targetStoreId },
          data: { isDefault: false },
        });
      }

      return tx.taxRate.create({
        data: {
          tenantId,
          storeId: targetStoreId,
          code: normalizedCode,
          name: dto.name.trim(),
          ratePercent: dto.ratePercent,
          isDefault: dto.isDefault ?? false,
        },
      });
    });

    await this.cache.invalidateTenantConfig(tenantId, 'tax-rates');
    return created;
  }

  async findAll(tenantId: string, storeId?: string) {
    const targetStoreId = await this.resolveStoreId(tenantId, storeId);
    return this.cache.wrap(`cfg:${tenantId}:tax-rates:${targetStoreId}:v3`, 900, async () => {
      return this.prisma.taxRate.findMany({
        where: { tenantId, storeId: targetStoreId },
        orderBy: [{ isDefault: 'desc' }, { code: 'asc' }],
      });
    });
  }

  async findOne(tenantId: string, id: string) {
    const taxRate = await this.prisma.taxRate.findFirst({
      where: { id, tenantId },
    });

    if (!taxRate) {
      throw new NotFoundException(`Tax rate with ID '${id}' not found.`);
    }

    return taxRate;
  }

  async update(tenantId: string, id: string, dto: UpdateTaxRateDto) {
    const current = await this.findOne(tenantId, id);
    const normalizedCode = dto.code ? dto.code.toUpperCase().trim() : undefined;

    if (normalizedCode && normalizedCode !== current.code) {
      const duplicate = await this.prisma.taxRate.findUnique({
        where: {
          tenantId_storeId_code: {
            tenantId,
            storeId: current.storeId,
            code: normalizedCode,
          },
        },
      });
      if (duplicate) {
        throw new ConflictException(`Tax rate code '${normalizedCode}' already exists for this branch.`);
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (normalizedCode && normalizedCode !== current.code) {
        // Serialize cross-branch code renames so shared Product.taxCode references cannot race
        await tx.$queryRawUnsafe(`SELECT id FROM "Tenant" WHERE id = $1 FOR UPDATE`, tenantId);
        const [usedByOtherBranch, referencedProducts] = await Promise.all([
          tx.taxRate.count({
            where: { tenantId, code: current.code, id: { not: id } },
          }),
          tx.product.count({
            where: { tenantId, taxCode: current.code },
          }),
        ]);

        if (usedByOtherBranch > 0 && referencedProducts > 0) {
          throw new ConflictException(
            `Cannot rename tax code '${current.code}' because another branch also uses it and ${referencedProducts} product(s) reference it. Create a new tax code instead or reassign those products first.`,
          );
        }
      }

      if (dto.isDefault) {
        await tx.$queryRawUnsafe(
          `SELECT id FROM "Store" WHERE id = $1 AND "tenantId" = $2 FOR UPDATE`,
          current.storeId,
          tenantId,
        );
        await tx.taxRate.updateMany({
          where: { tenantId, storeId: current.storeId, id: { not: id } },
          data: { isDefault: false },
        });
      }

      const saved = await tx.taxRate.update({
        where: { id },
        data: {
          ...(normalizedCode ? { code: normalizedCode } : {}),
          ...(dto.name ? { name: dto.name.trim() } : {}),
          ...(dto.ratePercent !== undefined ? { ratePercent: dto.ratePercent } : {}),
          ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
        },
      });

      if (normalizedCode && normalizedCode !== current.code) {
        const usedByOtherBranch = await tx.taxRate.count({
          where: { tenantId, code: current.code, id: { not: id } },
        });
        if (usedByOtherBranch === 0) {
          await tx.product.updateMany({
            where: { tenantId, taxCode: current.code },
            data: { taxCode: normalizedCode },
          });
        }
      }

      return saved;
    });

    await this.cache.invalidateTenantConfig(tenantId, 'tax-rates');
    if (normalizedCode && normalizedCode !== current.code) {
      await this.cache.invalidateStoreInventory(tenantId);
    }
    return updated;
  }

  async remove(tenantId: string, id: string) {
    const current = await this.findOne(tenantId, id);
    const deleted = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe(`SELECT id FROM "Tenant" WHERE id = $1 FOR UPDATE`, tenantId);
      const deletedRow = await tx.taxRate.delete({
        where: { id },
      });

      // Clear product references only if no other branch still defines this tax code
      const remainingWithSameCode = await tx.taxRate.count({
        where: { tenantId, code: current.code },
      });
      if (remainingWithSameCode === 0) {
        await tx.product.updateMany({
          where: { tenantId, taxCode: current.code },
          data: { taxCode: null },
        });
      }

      return deletedRow;
    });

    await this.cache.invalidateTenantConfig(tenantId, 'tax-rates');
    await this.cache.invalidateStoreInventory(tenantId);
    return deleted;
  }

  async getEffectiveTaxRate(
    tenantId: string,
    taxCode?: string | null,
    storeId?: string,
  ): Promise<number> {
    const targetStoreId = await this.resolveStoreId(tenantId, storeId);
    const branchRates = await this.prisma.taxRate.findMany({
      where: { tenantId, storeId: targetStoreId },
    });
    const branchDefault = branchRates.find((tr) => tr.isDefault);

    if (taxCode && taxCode.trim()) {
      const cleanCode = taxCode.toUpperCase().trim();
      const found = branchRates.find((tr) => tr.code.toUpperCase().trim() === cleanCode);
      if (found) {
        return Number(found.ratePercent);
      }
      if (cleanCode === 'EXEMPT' || cleanCode === 'ZERO') {
        return 0;
      }
      if (branchDefault) {
        return Number(branchDefault.ratePercent);
      }
      return 0;
    }

    return branchDefault ? Number(branchDefault.ratePercent) : 0;
  }
}
