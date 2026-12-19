import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { SkipSubscriptionCheck } from '../billing/decorators/skip-subscription-check.decorator';
import { PlatformAdminGuard } from './guards/platform-admin.guard';
import { AdminService } from './admin.service';
import {
  AdminActionReasonDto,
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
  getTenantDetail(@Param('tenantId', ParseUUIDPipe) tenantId: string) {
    return this.adminService.getTenantDetail(tenantId);
  }

  @Post('tenants/:tenantId/subscription/extend-trial')
  extendTrial(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() dto: ExtendTrialDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.adminService.extendTrial(tenantId, dto, actor);
  }

  @Post('tenants/:tenantId/subscription/renew')
  renewSubscription(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() dto: RenewSubscriptionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.adminService.renewSubscription(tenantId, dto, actor);
  }

  @Patch('tenants/:tenantId/subscription/status')
  updateSubscriptionStatus(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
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
    @Param('userId', ParseUUIDPipe) userId: string,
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

  @Post('system/queues/:queueName/retry-failed')
  retryFailedQueueJobs(
    @Param('queueName') queueName: string,
    @Body() dto: AdminActionReasonDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.adminService.retryFailedQueueJobs(queueName, dto.reason, actor);
  }

  @Post('system/queues/:queueName/clean-failed')
  cleanFailedQueueJobs(
    @Param('queueName') queueName: string,
    @Body() dto: AdminActionReasonDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.adminService.cleanFailedQueueJobs(queueName, dto.reason, actor);
  }

  @Post('system/scans/:scanType')
  triggerSystemScan(
    @Param('scanType') scanType: 'low-stock' | 'expiry' | 'anomalies' | 'search-sync',
    @Body() dto: AdminActionReasonDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.adminService.triggerSystemScan(scanType, dto.reason, actor);
  }

  @Get('audit-logs')
  listAuditLogs(@Query() query: ListAuditLogsQueryDto) {
    return this.adminService.listAuditLogs(query);
  }
}
