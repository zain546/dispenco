import { Injectable, Logger, Optional, BadRequestException, NotFoundException, ConflictException, BadGatewayException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { RedisCacheService } from '../cache/redis-cache.service';
import { SubscriptionService } from './subscription.service';
import { NotificationsService } from '../notifications/notifications.service';
import * as crypto from 'crypto';

@Injectable()
export class SafepayService {
  private readonly logger = new Logger(SafepayService.name);

  private readonly env: 'sandbox' | 'production';
  private readonly apiKey: string;
  private readonly secretKey: string;
  private readonly webhookSecret: string;
  private readonly apiBaseUrl: string;
  private readonly checkoutBaseUrl: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly cache: RedisCacheService,
    private readonly subscriptionService: SubscriptionService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {
    const rawEnv = (this.configService.get<string>('SAFEPAY_ENV') || 'sandbox').trim().toLowerCase();
    this.env = rawEnv === 'production' ? 'production' : 'sandbox';
    this.apiKey = (this.configService.get<string>('SAFEPAY_API_KEY') || '').trim();
    this.secretKey = (this.configService.get<string>('SAFEPAY_SECRET_KEY') || '').trim();
    this.webhookSecret = (this.configService.get<string>('SAFEPAY_WEBHOOK_SECRET') || '').trim();

    this.apiBaseUrl =
      this.env === 'production'
        ? 'https://api.getsafepay.com'
        : 'https://sandbox.api.getsafepay.com';

    this.checkoutBaseUrl =
      this.env === 'production'
        ? 'https://getsafepay.com/checkout/pay'
        : 'https://sandbox.api.getsafepay.com/checkout/pay';
  }

  private getPublicClientUrl(): string {
    const appPublic = this.configService.get<string>('APP_PUBLIC_URL')?.trim();
    const frontend = this.configService.get<string>('FRONTEND_URL')?.trim();
    const clientRaw = this.configService.get<string>('CLIENT_URL')?.trim();
    const firstClient = clientRaw ? clientRaw.split(',')[0].trim() : '';
    const base = appPublic || frontend || firstClient || 'http://localhost:3000';
    return base.replace(/\/+$/, '');
  }

  private hasValidGatewayKeys(): boolean {
    return (
      Boolean(this.apiKey) &&
      Boolean(this.secretKey) &&
      !this.apiKey.includes('test_key') &&
      !this.secretKey.includes('sandbox_secret')
    );
  }

  /**
   * Initializes a Safepay hosted checkout order tracker and creates a pending invoice
   */
  async createCheckoutSession(tenantId: string) {
    const subscription = await this.subscriptionService.getOrCreateSubscriptionRecord(tenantId);

    const now = new Date();
    const baseDate =
      subscription.currentPeriodEnd && subscription.currentPeriodEnd > now
        ? subscription.currentPeriodEnd
        : (subscription.trialEndsAt > now ? subscription.trialEndsAt : now);

    const periodEnd = new Date(baseDate);
    periodEnd.setDate(periodEnd.getDate() + (subscription.plan.intervalDays || 30));

    const invoiceNumber = `INV-${now.getFullYear()}-${crypto.randomInt(100000, 999999)}`;
    const amountPkr = subscription.plan.priceMinor / 100;

    if (this.env === 'production' && !this.hasValidGatewayKeys()) {
      this.logger.error('Safepay production keys are missing or still set to sandbox placeholders');
      throw new BadGatewayException('Payment gateway is not configured for live payments yet.');
    }

    let trackerToken: string;

    // Check if live/sandbox credentials are configured
    if (this.hasValidGatewayKeys()) {
      try {
        const response = await fetch(`${this.apiBaseUrl}/order/v1/init`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-SFPY-MERCHANT-SECRET': this.secretKey,
          },
          body: JSON.stringify({
            client: this.apiKey,
            amount: amountPkr,
            currency: 'PKR',
            environment: this.env,
          }),
          signal: AbortSignal.timeout(15000),
        });

        const json = await response.json();
        if (response.ok && json?.data?.token) {
          trackerToken = json.data.token;
        } else {
          if (this.env === 'production') {
            this.logger.error(`Safepay init failed (${response.status}): ${JSON.stringify(json)}`);
            throw new BadGatewayException('Payment gateway initialization failed. Please try again.');
          }
          this.logger.warn(`Safepay init returned non-standard format: ${JSON.stringify(json)}`);
          trackerToken = `track_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
        }
      } catch (err: any) {
        if (err instanceof BadGatewayException) {
          throw err;
        }
        if (this.env === 'production') {
          throw new BadGatewayException(`Payment gateway error: ${err.message}`);
        }
        this.logger.error(`Failed to call Safepay init API: ${err.message}. Using fallback token.`);
        trackerToken = `track_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      }
    } else {
      // Sandbox development fallback
      trackerToken = `track_dev_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    }

    // Save pending invoice in database
    await this.prisma.subscriptionInvoice.create({
      data: {
        subscriptionId: subscription.id,
        tenantId,
        invoiceNumber,
        amountMinor: subscription.plan.priceMinor,
        currency: 'PKR',
        status: 'PENDING',
        periodStart: baseDate,
        periodEnd,
        provider: 'SAFEPAY',
        providerTrackerId: trackerToken,
      },
    });

    const clientUrl = this.getPublicClientUrl();
    const redirectUrl = `${clientUrl}/api/safepay/return`;
    const cancelUrl = `${clientUrl}/settings?tab=billing&status=cancelled`;

    const checkoutUrl = `${this.checkoutBaseUrl}?env=${this.env}&beacon=${encodeURIComponent(trackerToken)}&source=custom&order_id=${encodeURIComponent(invoiceNumber)}&redirect_url=${encodeURIComponent(redirectUrl)}&cancel_url=${encodeURIComponent(cancelUrl)}&webhooks=true`;

    return {
      success: true,
      checkoutUrl,
      tracker: trackerToken,
      invoiceNumber,
      amountPkr,
      currency: 'PKR',
      environment: this.env,
    };
  }

  /**
   * Verifies the session upon user redirect back from Safepay
   */
  async verifySession(tracker: string, tenantId: string) {
    if (!tracker) {
      throw new BadRequestException('A payment tracker is required');
    }

    const invoice = await this.prisma.subscriptionInvoice.findUnique({
      where: { providerTrackerId: tracker },
    });

    if (!invoice || invoice.tenantId !== tenantId) throw new NotFoundException('Payment not found');
    // A browser return URL is not proof of payment. Only the verified webhook
    // may settle an invoice and extend the subscription.
    if (invoice.status !== 'PAID') throw new ConflictException('Payment confirmation is pending');

    return this.subscriptionService.getTenantSubscription(tenantId);
  }

  /**
   * Verifies the cryptographic HMAC SHA-256 signature from Safepay webhook headers
   */
  verifyWebhookSignature(rawBody: string, signatureHeader?: string): boolean {
    if (!signatureHeader || !this.webhookSecret || !rawBody) {
      return false;
    }

    try {
      const normalizedSig = signatureHeader.trim().replace(/^sha256=/i, '');
      const hmac = crypto.createHmac('sha256', this.webhookSecret);
      const calculatedSignature = hmac.update(rawBody).digest('hex');

      const sigBuf = Buffer.from(normalizedSig, 'hex');
      const calcBuf = Buffer.from(calculatedSignature, 'hex');
      if (sigBuf.length === 0 || sigBuf.length !== calcBuf.length) {
        return false;
      }

      return crypto.timingSafeEqual(sigBuf, calcBuf);
    } catch (err) {
      this.logger.error(`Error verifying webhook signature: ${err}`);
      return false;
    }
  }

  private extractTracker(payload: any): string | undefined {
    const rawTracker = payload?.data?.tracker ?? payload?.tracker ?? payload?.data?.notification?.tracker;
    if (typeof rawTracker === 'string' && rawTracker.trim()) {
      return rawTracker.trim();
    }
    if (rawTracker && typeof rawTracker === 'object' && typeof rawTracker.token === 'string') {
      return rawTracker.token.trim();
    }
    return undefined;
  }

  /**
   * Processes incoming webhook notification from Safepay
   */
  async handleWebhook(
    rawBody: string,
    signature?: string,
    payload?: any,
    headers?: { eventId?: string; eventType?: string },
  ) {
    const eventType = payload?.event || payload?.type || payload?.webhook_event_type;
    if (!eventType) throw new BadRequestException('Missing webhook event type');

    // Verify signature in production
    if (this.env === 'production' || process.env.NODE_ENV === 'production') {
      if (!this.webhookSecret) throw new BadRequestException('Webhook verification is not configured');
      const isValid = this.verifyWebhookSignature(rawBody, signature);
      if (!isValid) {
        throw new BadRequestException('Invalid Safepay webhook signature');
      }
    }

    const tracker = this.extractTracker(payload);
    const eventId =
      headers?.eventId?.trim() ||
      payload?.id ||
      (tracker ? `${tracker}:${eventType}` : `evt_${Date.now()}`);

    // Check if event was already processed (Idempotency)
    const existingEvent = await this.prisma.billingWebhookEvent.findUnique({
      where: { id: eventId },
    });

    if (existingEvent?.processedAt) {
      return { received: true, alreadyProcessed: true };
    }

    // Log the incoming webhook event
    await this.prisma.billingWebhookEvent.upsert({
      where: { id: eventId },
      update: { payload: payload || {}, type: eventType },
      create: {
        id: eventId,
        provider: 'SAFEPAY',
        type: eventType,
        payload: payload || {},
      },
    });

    const paymentRef =
      payload?.data?.reference ||
      payload?.data?.notification?.reference ||
      payload?.reference;

    const isSuccessEvent = eventType === 'payment.succeeded' || eventType === 'payment.completed';
    const isFailureEvent =
      eventType === 'payment.failed' ||
      eventType === 'payment.cancelled' ||
      eventType === 'payment.expired';

    if (isSuccessEvent && tracker) {
      const invoice = await this.prisma.subscriptionInvoice.findUnique({
        where: { providerTrackerId: tracker },
        include: { subscription: { include: { plan: true } } },
      });

      const needsExtensionRecovery =
        invoice?.status === 'PAID' &&
        (!invoice.subscription?.currentPeriodEnd ||
          invoice.subscription.currentPeriodEnd < invoice.periodEnd);

      if (invoice && (invoice.status !== 'PAID' || needsExtensionRecovery)) {
        const settled = await this.prisma.$transaction(async (tx) => {
          if (invoice.status !== 'PAID') {
            const updated = await tx.subscriptionInvoice.updateMany({
              where: { id: invoice.id, status: { not: 'PAID' } },
              data: {
                status: 'PAID',
                paidAt: new Date(),
                providerPaymentRef: paymentRef || tracker,
              },
            });
            if (updated.count === 0) {
              return false;
            }
          } else {
            const currentSub = await tx.subscription.findUnique({
              where: { tenantId: invoice.tenantId },
              select: { currentPeriodEnd: true },
            });
            if (currentSub?.currentPeriodEnd && currentSub.currentPeriodEnd >= invoice.periodEnd) {
              return false;
            }
          }

          await this.subscriptionService.extendSubscriptionPeriod(
            invoice.tenantId,
            invoice.subscription?.plan?.intervalDays || 30,
            {
              existingInvoiceId: invoice.id,
              createInvoice: false,
              tx,
            },
          );
          return true;
        });

        if (settled) {
          await this.cache.invalidateTenantConfig(invoice.tenantId, 'subscription');
          this.logger.log(`Subscription for tenant ${invoice.tenantId} successfully extended via Safepay (${eventType})`);

          // Non-blocking payment receipt email to the tenant owner
          if (this.notifications) {
            this.sendReceiptForInvoice(invoice).catch((err) =>
              this.logger.warn(`Failed to send payment receipt email: ${err?.message || err}`),
            );
          }
        }
      }
    } else if (isFailureEvent && tracker) {
      await this.prisma.subscriptionInvoice.updateMany({
        where: { providerTrackerId: tracker, status: 'PENDING' },
        data: {
          status: eventType === 'payment.expired' ? 'EXPIRED' : 'FAILED',
          failureReason: payload?.data?.reason || eventType,
        },
      });
    }

    // Mark event as processed
    await this.prisma.billingWebhookEvent.update({
      where: { id: eventId },
      data: { processedAt: new Date() },
    });

    return { received: true, success: true };
  }

  private async sendReceiptForInvoice(invoice: {
    tenantId: string;
    invoiceNumber: string;
    amountMinor: number;
    periodStart: Date;
    periodEnd: Date;
  }) {
    if (!this.notifications) return;
    const owner = await this.prisma.user.findFirst({
      where: { tenantId: invoice.tenantId, isActive: true },
      orderBy: { createdAt: 'asc' },
      select: { email: true, name: true, tenant: { select: { name: true } } },
    });
    if (!owner?.email) return;

    const fmt = (d: Date) =>
      d.toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' });
    const billingPeriod = `${fmt(invoice.periodStart)} – ${fmt(invoice.periodEnd)}`;

    await this.notifications.sendPaymentReceiptEmail(owner.email, {
      ownerName: owner.name,
      storeName: owner.tenant?.name || 'Your Pharmacy',
      invoiceNumber: invoice.invoiceNumber,
      amountPkr: Math.round(invoice.amountMinor / 100),
      billingPeriod,
    });
  }
}
