import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { RedisCacheModule } from '../cache/redis-cache.module';
import { BillingModule } from '../billing/billing.module';
import { HealthModule } from '../health/health.module';
import { JobsModule } from '../jobs/jobs.module';
import { SearchModule } from '../search/search.module';
import { PlatformAdminGuard } from './guards/platform-admin.guard';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    RedisCacheModule,
    BillingModule,
    HealthModule,
    JobsModule,
    SearchModule,
  ],
  controllers: [AdminController],
  providers: [AdminService, PlatformAdminGuard],
})
export class AdminModule {}
