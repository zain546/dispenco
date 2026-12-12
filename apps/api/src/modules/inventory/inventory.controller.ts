import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { ReceiveStockDto } from './dtos/receive-stock.dto';
import { UpdateBatchDto } from './dtos/update-batch.dto';
import { SelectFefoBatchesDto } from './dtos/select-fefo-batches.dto';
import { AdjustStockDto } from './dtos/adjust-stock.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Permission } from '@dispenco/types';

@Controller('inventory')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  /**
   * POST /api/v1/inventory/receive
   * Receive incoming stock shipment batch for an existing medicine
   */
  @Post('receive')
  @RequirePermissions(Permission.INVENTORY_CREATE)
  async receiveStock(
    @CurrentUser('tenantId') tenantId: string,
    @Body() dto: ReceiveStockDto,
  ) {
    return this.inventoryService.receiveStock(tenantId, dto);
  }

  /**
   * GET /api/v1/inventory/barcode/:barcode
   * Step 1.13 — Lookup product and active FEFO-ordered batches by barcode
   */
  @Get('barcode/:barcode')
  @RequirePermissions(Permission.INVENTORY_READ)
  async lookupByBarcode(
    @CurrentUser('tenantId') tenantId: string,
    @Param('barcode') barcode: string,
    @Query('storeId') storeId?: string,
  ) {
    return this.inventoryService.lookupByBarcode(tenantId, barcode, storeId);
  }

  /**
   * GET /api/v1/inventory/products/:productId/batches
   * Get FEFO-ordered batches for a product
   */
  @Get('products/:productId/batches')
  @RequirePermissions(Permission.INVENTORY_READ)
  async getProductBatches(
    @CurrentUser('tenantId') tenantId: string,
    @Param('productId') productId: string,
    @Query('storeId') storeId?: string,
  ) {
    return this.inventoryService.getProductBatches(tenantId, productId, storeId);
  }

  /**
   * PATCH /api/v1/inventory/batches/:batchId
   * Update details of a specific batch (batchNumber, expiryDate, prices, quantityRemaining)
   */
  @Patch('batches/:batchId')
  @RequirePermissions(Permission.INVENTORY_UPDATE)
  async updateBatch(
    @CurrentUser('tenantId') tenantId: string,
    @CurrentUser('userId') userId: string,
    @Param('batchId') batchId: string,
    @Body() dto: UpdateBatchDto,
  ) {
    return this.inventoryService.updateBatch(tenantId, userId, batchId, dto);
  }

  /**
   * POST /api/v1/inventory/select-fefo-batches
   * Calculate FEFO batch deduction plan for sale checkout
   */
  @Post('select-fefo-batches')
  @RequirePermissions(Permission.SALES_CREATE)
  async selectFefoBatches(
    @CurrentUser('tenantId') tenantId: string,
    @Body() dto: SelectFefoBatchesDto,
  ) {
    return this.inventoryService.selectBatchesForSale(
      tenantId,
      dto.productId,
      dto.quantityNeeded,
      dto.storeId,
      dto.allowExpired,
      undefined,
      undefined,
      undefined,
      dto.unitType === 'UNIT' ? 'UNIT' : 'PACK',
    );
  }

  /**
   * POST /api/v1/inventory/batches/:batchId/adjust
   * Step 1.11 — Manual stock adjustment (damage, recount, loss, writeoff)
   * Writes an immutable AuditLog paper trail entry.
   */
  @Post('batches/:batchId/adjust')
  @RequirePermissions(Permission.INVENTORY_ADJUST)
  async adjustBatchStock(
    @CurrentUser('tenantId') tenantId: string,
    @CurrentUser('userId') userId: string,
    @Param('batchId') batchId: string,
    @Body() dto: AdjustStockDto,
  ) {
    return this.inventoryService.adjustBatchStock(tenantId, userId, batchId, dto);
  }

  /**
   * GET /api/v1/inventory/expiry-risk-forecast
   * Step 4.1 — Advanced Expiry-Risk Forecasting based on product sales velocity
   */
  @Get('expiry-risk-forecast')
  @RequirePermissions(Permission.INVENTORY_READ)
  async getExpiryRiskForecast(
    @CurrentUser('tenantId') tenantId: string,
    @Query('storeId') storeId?: string,
    @Query('timeframeDays') timeframeDays?: string,
    @Query('riskFilter') riskFilter?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
  ) {
    return this.inventoryService.getExpiryRiskForecast(tenantId, {
      storeId,
      timeframeDays: timeframeDays ? Number(timeframeDays) : undefined,
      riskFilter,
      search,
      limit: limit ? Number(limit) : undefined,
    });
  }

  /**
   * GET /api/v1/inventory/aggregation
   * GET /api/v1/inventory
   * Step 1.10 — Inventory aggregation per store / product across active batches
   */
  @Get('aggregation')
  @RequirePermissions(Permission.INVENTORY_READ)
  async getInventoryAggregation(
    @CurrentUser('tenantId') tenantId: string,
    @Query('storeId') storeId?: string,
    @Query('inStockOnly') inStockOnly?: string,
    @Query('lowStockOnly') lowStockOnly?: string,
    @Query('expiringSoonOnly') expiringSoonOnly?: string,
    @Query('priorityOnly') priorityOnly?: string,
    @Query('unstockedOnly') unstockedOnly?: string,
    @Query('expiryAlertDays') expiryAlertDays?: string,
    @Query('lowStockThreshold') lowStockThreshold?: string,
    @Query('search') search?: string,
  ) {
    return this.inventoryService.getInventoryAggregation(tenantId, {
      storeId,
      inStockOnly: inStockOnly === 'true',
      lowStockOnly: lowStockOnly === 'true',
      expiringSoonOnly: expiringSoonOnly === 'true',
      priorityOnly: priorityOnly === 'true',
      unstockedOnly: unstockedOnly === 'true',
      expiryAlertDays: expiryAlertDays ? Number(expiryAlertDays) : undefined,
      lowStockThreshold: lowStockThreshold ? Number(lowStockThreshold) : undefined,
      search,
    });
  }

  @Get()
  @RequirePermissions(Permission.INVENTORY_READ)
  async getInventoryOverview(
    @CurrentUser('tenantId') tenantId: string,
    @Query('storeId') storeId?: string,
    @Query('inStockOnly') inStockOnly?: string,
    @Query('lowStockOnly') lowStockOnly?: string,
    @Query('expiringSoonOnly') expiringSoonOnly?: string,
    @Query('priorityOnly') priorityOnly?: string,
    @Query('unstockedOnly') unstockedOnly?: string,
    @Query('expiryAlertDays') expiryAlertDays?: string,
    @Query('lowStockThreshold') lowStockThreshold?: string,
    @Query('search') search?: string,
  ) {
    return this.getInventoryAggregation(
      tenantId,
      storeId,
      inStockOnly,
      lowStockOnly,
      expiringSoonOnly,
      priorityOnly,
      unstockedOnly,
      expiryAlertDays,
      lowStockThreshold,
      search,
    );
  }
}



