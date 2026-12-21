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

  async create(tenantId: string, dto: CreateTaxRateDto) {
    const normalizedCode = dto.code.toUpperCase().trim();
    const existing = await this.prisma.taxRate.findUnique({
      where: {
        tenantId_code: {
          tenantId,
          code: normalizedCode,
        },
      },
    });

    if (existing) {
      throw new ConflictException(`Tax rate code '${normalizedCode}' already exists.`);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.$queryRawUnsafe(`SELECT id FROM "Tenant" WHERE id = $1 FOR UPDATE`, tenantId);
        await tx.taxRate.updateMany({
          where: { tenantId },
          data: { isDefault: false },
        });
      }

      return tx.taxRate.create({
        data: {
          tenantId,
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

  async findAll(tenantId: string) {
    return this.cache.wrap(`cfg:${tenantId}:tax-rates:v2`, 900, async () => {
      return this.prisma.taxRate.findMany({
        where: { tenantId },
        orderBy: { code: 'asc' },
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
          tenantId_code: {
            tenantId,
            code: normalizedCode,
          },
        },
      });
      if (duplicate) {
        throw new ConflictException(`Tax rate code '${normalizedCode}' already exists.`);
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.$queryRawUnsafe(`SELECT id FROM "Tenant" WHERE id = $1 FOR UPDATE`, tenantId);
        await tx.taxRate.updateMany({
          where: { tenantId, id: { not: id } },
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
        await tx.product.updateMany({
          where: { tenantId, taxCode: current.code },
          data: { taxCode: normalizedCode },
        });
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
      // Clear product references atomically so products fall back to the store/tenant default rate
      await tx.product.updateMany({
        where: { tenantId, taxCode: current.code },
        data: { taxCode: null },
      });

      return tx.taxRate.delete({
        where: { id },
      });
    });

    await this.cache.invalidateTenantConfig(tenantId, 'tax-rates');
    await this.cache.invalidateStoreInventory(tenantId);
    return deleted;
  }

  async getEffectiveTaxRate(tenantId: string, taxCode?: string | null): Promise<number> {
    if (!taxCode) return 0;
    const cleanCode = taxCode.toUpperCase().trim();

    const found = await this.prisma.taxRate.findUnique({
      where: {
        tenantId_code: {
          tenantId,
          code: cleanCode,
        },
      },
    });

    if (found) {
      return Number(found.ratePercent);
    }

    switch (cleanCode) {
      case 'EXEMPT':
      case 'ZERO':
        return 0;
      case 'REDUCED_5':
      case 'REDUCED':
        return 5;
      case 'STANDARD':
      case 'GST_18':
      case 'DEFAULT':
        return 18;
      default:
        return 0;
    }
  }
}
