import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { QUEUE_SCHEDULER, QUEUE_NOTIFICATIONS } from './jobs.constants';

@Injectable()
export class JobsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(JobsService.name);

  constructor(
    @InjectQueue(QUEUE_SCHEDULER) private readonly schedulerQueue: Queue,
    @InjectQueue(QUEUE_NOTIFICATIONS) private readonly notificationsQueue: Queue,
  ) {}

  async onApplicationBootstrap() {
    try {
      this.logger.log('Enqueuing verification no-op job on scheduler queue...');
      await this.schedulerQueue.add(
        'noop',
        { test: true },
        { removeOnComplete: true, attempts: 1 },
      );

      this.logger.log('Scheduling hourly low-stock scan job...');
      await (this.schedulerQueue.add as any)(
        'scan-low-stock',
        { source: 'scheduled' },
        {
          repeat: {
            pattern: '0 * * * *',
          },
          jobId: 'hourly-low-stock-scan',
          removeOnComplete: 100,
        },
      );

      this.logger.log('Scheduling daily batch expiry scan job...');
      await (this.schedulerQueue.add as any)(
        'scan-expiry',
        { source: 'scheduled' },
        {
          repeat: {
            pattern: '0 2 * * *',
          },
          jobId: 'daily-expiry-scan',
          removeOnComplete: 100,
        },
      );

      this.logger.log('Scheduling nightly operational integrity anomaly scan job...');
      await (this.schedulerQueue.add as any)(
        'scan-anomalies',
        { source: 'scheduled' },
        {
          repeat: {
            pattern: '0 3 * * *',
          },
          jobId: 'nightly-anomaly-scan',
          removeOnComplete: 100,
        },
      );

      this.logger.log('BullMQ scheduled jobs registered successfully.');
    } catch (err: any) {
      this.logger.error(`Failed to register BullMQ jobs: ${err.message}`);
    }
  }

  async triggerLowStockScan(tenantId?: string) {
    return this.schedulerQueue.add(
      'scan-low-stock',
      { source: 'manual-trigger', tenantId, timestamp: new Date().toISOString() },
      { removeOnComplete: true },
    );
  }

  async triggerExpiryScan(tenantId?: string) {
    return this.schedulerQueue.add(
      'scan-expiry',
      { source: 'manual-trigger', tenantId, timestamp: new Date().toISOString() },
      { removeOnComplete: true },
    );
  }

  async triggerAnomalyScan(tenantId?: string) {
    return this.schedulerQueue.add(
      'scan-anomalies',
      { source: 'manual-trigger', tenantId, timestamp: new Date().toISOString() },
      { removeOnComplete: true },
    );
  }

  async queueOutboundMessage(jobData: {
    tenantId: string;
    recipientPhone: string;
    channel: 'WHATSAPP' | 'SMS';
    messageText: string;
    mediaUrl?: string;
    metadata?: Record<string, any>;
  }) {
    return this.notificationsQueue.add('send-message', jobData, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 5000,
      },
      removeOnComplete: 100,
      removeOnFail: 500,
    });
  }

  async isHealthy(): Promise<boolean> {
    try {
      await this.schedulerQueue.getJobCounts();
      return true;
    } catch (err) {
      this.logger.error(`BullMQ Redis healthcheck error: ${err}`);
      return false;
    }
  }

  async getQueueStats() {
    const queues = [
      { name: QUEUE_SCHEDULER, queue: this.schedulerQueue },
      { name: QUEUE_NOTIFICATIONS, queue: this.notificationsQueue },
    ];

    return Promise.all(
      queues.map(async ({ name, queue }) => {
        try {
          const counts = await queue.getJobCounts(
            'waiting',
            'active',
            'completed',
            'failed',
            'delayed',
          );
          return {
            name,
            available: true,
            waiting: counts.waiting ?? 0,
            active: counts.active ?? 0,
            completed: counts.completed ?? 0,
            failed: counts.failed ?? 0,
            delayed: counts.delayed ?? 0,
          };
        } catch {
          return {
            name,
            available: false,
            waiting: 0,
            active: 0,
            completed: 0,
            failed: 0,
            delayed: 0,
          };
        }
      }),
    );
  }

  private getQueueByName(queueName: string): Queue | null {
    if (queueName === QUEUE_SCHEDULER) return this.schedulerQueue;
    if (queueName === QUEUE_NOTIFICATIONS) return this.notificationsQueue;
    return null;
  }

  async retryFailedJobs(queueName: string, limit = 100): Promise<number> {
    const queue = this.getQueueByName(queueName);
    if (!queue) {
      throw new Error(`Unknown queue: ${queueName}`);
    }
    const failed = await queue.getFailed(0, limit - 1);
    let retried = 0;
    for (const job of failed) {
      try {
        await job.retry();
        retried += 1;
      } catch (err: any) {
        this.logger.warn(`Could not retry job ${job.id} in ${queueName}: ${err?.message}`);
      }
    }
    return retried;
  }

  async cleanFailedJobs(queueName: string, limit = 500): Promise<number> {
    const queue = this.getQueueByName(queueName);
    if (!queue) {
      throw new Error(`Unknown queue: ${queueName}`);
    }
    const removed = await queue.clean(0, limit, 'failed');
    return removed.length;
  }
}
