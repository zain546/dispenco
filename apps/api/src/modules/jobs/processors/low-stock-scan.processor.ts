import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import {
  getPackSizeFromAttributes,
  getBatchEquivalentPacks,
} from '../../../common/utils/stock-units.util';

@Injectable()
export class LowStockScanProcessor {
  private readonly logger = new Logger(LowStockScanProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async process(job: Job<any, any, string>): Promise<any> {
    if (job.name === 'scan-low-stock') {
      return this.handleLowStockScan(job.data?.tenantId);
    }
  }

  private async handleLowStockScan(tenantId?: string) {
    this.logger.log(
      tenantId
        ? `Starting low-stock inventory scan for tenant ${tenantId}...`
        : 'Starting automated low-stock inventory scan across all tenants...',
    );

    const tenants = tenantId
      ? [{ id: tenantId }]
      : await this.prisma.tenant.findMany({ select: { id: true } });

    let totalProcessed = 0;
    let totalFlagged = 0;
    const tenantOwnerPhoneMap = new Map<string, string | null>();

    for (const tenant of tenants) {
      const products = await this.prisma.product.findMany({
        where: {
          tenantId: tenant.id,
          isActive: true,
        },
        include: {
          batches: {
            where: {
              tenantId: tenant.id,
              OR: [{ quantityRemaining: { gt: 0 } }, { looseUnitsRemaining: { gt: 0 } }],
            },
            select: { quantityRemaining: true, looseUnitsRemaining: true },
          },
        },
      });

      totalProcessed += products.length;

      for (const product of products) {
        const packSize = getPackSizeFromAttributes(product.attributes);
        const sealedPacks = product.batches.reduce(
          (sum, batch) => sum + batch.quantityRemaining,
          0,
        );
        const looseUnits = product.batches.reduce(
          (sum, batch) => sum + (batch.looseUnitsRemaining ?? 0),
          0,
        );
        const equivalentStock = product.batches.reduce(
          (sum, batch) => sum + getBatchEquivalentPacks(batch, packSize),
          0,
        );
        const stockLabel =
          looseUnits > 0 && packSize > 1
            ? `${sealedPacks} ${product.unit}(s) + ${looseUnits} loose unit(s)`
            : `${sealedPacks} ${product.unit}(s)`;

        if (equivalentStock <= product.lowStockThreshold) {
          totalFlagged++;
          await this.notificationsService.createLowStockNotifications(
            product.tenantId,
            product.id,
            product.name,
            sealedPacks,
            product.lowStockThreshold,
            stockLabel,
          );

          // Cached owner phone lookup per tenant to avoid repeated DB roundtrips in loop
          try {
            if (!tenantOwnerPhoneMap.has(product.tenantId)) {
              const owner = await this.prisma.user.findFirst({
                where: {
                  tenantId: product.tenantId,
                  phone: { not: null },
                },
                select: { phone: true },
              });
              tenantOwnerPhoneMap.set(product.tenantId, owner?.phone || null);
            }

            const phone = tenantOwnerPhoneMap.get(product.tenantId);
            if (phone) {
              await this.notificationsService.sendMessage(
                product.tenantId,
                phone,
                'LOW_STOCK_ALERT',
                {
                  storeName: 'Pharmacy Dispensary',
                  productName: product.name,
                  currentStock:
                    looseUnits > 0 && packSize > 1
                      ? `${sealedPacks} ${product.unit} + ${looseUnits} loose`
                      : sealedPacks,
                  threshold: product.lowStockThreshold,
                },
                'WHATSAPP',
              );
            }
          } catch (e: any) {
            this.logger.warn(`Could not dispatch external low-stock alert: ${e.message}`);
          }
        }
      }
    }

    this.logger.log(`Completed low-stock scan. Processed ${totalProcessed} products, flagged ${totalFlagged}.`);
    return { processed: totalProcessed, flagged: totalFlagged };
  }
}
