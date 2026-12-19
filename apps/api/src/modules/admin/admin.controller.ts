import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { SkipSubscriptionCheck } from '../billing/decorators/skip-subscription-check.decorator';
import { PlatformAdminGuard } from './guards/platform-admin.guard';
import { AdminService } from './admin.service';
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

@Controller('admin')
@SkipSubscriptionCheck()
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  getOverview() {
    return this.adminService.getOverview();
  }

  @Get('tenants')
  listTenants(@Query() query: ListTenantsQueryDto) {
    return this.adminService.listTenants(query);
  }

  @Get('tenants/:tenantId')
  getTenantDetail(@Param('tenantId') tenantId: string) {
    return this.adminService.getTenantDetail(tenantId);
  }

  @Post('tenants/:tenantId/subscription/extend-trial')
  extendTrial(
    @Param('tenantId') tenantId: string,
    @Body() dto: ExtendTrialDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.adminService.extendTrial(tenantId, dto, actor);
  }

  @Post('tenants/:tenantId/subscription/renew')
  renewSubscription(
    @Param('tenantId') tenantId: string,
    @Body() dto: RenewSubscriptionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.adminService.renewSubscription(tenantId, dto, actor);
  }

  @Patch('tenants/:tenantId/subscription/status')
  updateSubscriptionStatus(
    @Param('tenantId') tenantId: string,
    @Body() dto: UpdateSubscriptionStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.adminService.updateSubscriptionStatus(tenantId, dto, actor);
  }

  @Get('users')
  listUsers(@Query() query: ListUsersQueryDto) {
    return this.adminService.listUsers(query);
  }

  @Patch('users/:userId/status')
  updateUserStatus(
    @Param('userId') userId: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.adminService.updateUserStatus(userId, dto, actor);
  }

  @Get('billing/invoices')
  listInvoices(@Query() query: ListInvoicesQueryDto) {
    return this.adminService.listInvoices(query);
  }

  @Get('billing/webhooks')
  listWebhookEvents(@Query() query: ListWebhooksQueryDto) {
    return this.adminService.listWebhookEvents(query);
  }

  @Get('system/health')
  getSystemHealth() {
    return this.adminService.getSystemHealth();
  }

  @Get('audit-logs')
  listAuditLogs(@Query() query: ListAuditLogsQueryDto) {
    return this.adminService.listAuditLogs(query);
  }
}
