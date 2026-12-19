export type EffectiveSubscriptionStatus =
  | 'TRIALING'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'EXPIRED'
  | 'CANCELED';

export type AdminTenantStatusFilter =
  | 'ALL'
  | 'ACTIVE'
  | 'TRIALING'
  | 'EXPIRING_SOON'
  | 'EXPIRED'
  | 'PAST_DUE'
  | 'CANCELED';

export type PlatformAuditAction =
  | 'SUBSCRIPTION_EXTEND_TRIAL'
  | 'SUBSCRIPTION_RENEW'
  | 'SUBSCRIPTION_UPDATE_STATUS'
  | 'USER_TOGGLE_ACTIVE'
  | 'USER_REVOKE_SESSIONS'
  | 'SYSTEM_RETRY_FAILED_JOBS'
  | 'SYSTEM_CLEAN_FAILED_JOBS'
  | 'SYSTEM_TRIGGER_SCAN';

export interface AdminExpiringTenantItem {
  tenantId: string;
  tenantName: string;
  ownerName: string | null;
  ownerEmail: string | null;
  ownerPhone: string | null;
  effectiveStatus: EffectiveSubscriptionStatus;
  expiresAt: string;
  daysRemaining: number;
  storeCount: number;
}

export interface AdminRecentSignupItem {
  tenantId: string;
  tenantName: string;
  ownerName: string | null;
  ownerEmail: string | null;
  ownerPhone: string | null;
  createdAt: string;
  effectiveStatus: EffectiveSubscriptionStatus;
  storeCount: number;
}

export interface AdminOverviewResponse {
  counts: {
    tenants: number;
    stores: number;
    activeStores: number;
    users: number;
    activeUsers: number;
    newSignups7d: number;
    newSignups30d: number;
    failedWebhooks7d: number;
  };
  subscriptions: {
    active: number;
    trialing: number;
    expiringSoon7d: number;
    expired: number;
    pastDue: number;
    canceled: number;
  };
  revenue: {
    currency: string;
    estimatedMrrPkr: number;
    paidLast30dPkr: number;
    paidAllTimePkr: number;
    paidInvoicesCount: number;
  };
  expiringSoon: AdminExpiringTenantItem[];
  recentSignups: AdminRecentSignupItem[];
  generatedAt: string;
}

export interface AdminTenantSubscriptionSummary {
  id: string;
  rawStatus: EffectiveSubscriptionStatus;
  effectiveStatus: EffectiveSubscriptionStatus;
  planCode: string;
  planName: string;
  pricePkr: number;
  trialEndsAt: string;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  expiresAt: string;
  daysRemaining: number;
  isTrial: boolean;
  isExpired: boolean;
  cancelAtPeriodEnd: boolean;
}

export interface AdminTenantSummary {
  id: string;
  name: string;
  createdAt: string;
  owner: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
  } | null;
  counts: {
    stores: number;
    users: number;
    products: number;
    sales: number;
  };
  lastSaleAt: string | null;
  subscription: AdminTenantSubscriptionSummary | null;
}

export interface AdminPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AdminPaginatedResponse<T> {
  items: T[];
  meta: AdminPaginationMeta;
}

export interface AdminInvoiceSummary {
  id: string;
  tenantId: string;
  tenantName: string;
  invoiceNumber: string;
  amountPkr: number;
  currency: string;
  status: 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'REFUNDED';
  provider: string;
  providerTrackerId: string | null;
  providerPaymentRef: string | null;
  periodStart: string;
  periodEnd: string;
  paidAt: string | null;
  failureReason: string | null;
  createdAt: string;
}

export interface AdminWebhookEventSummary {
  id: string;
  provider: string;
  type: string;
  payload: unknown;
  processedAt: string | null;
  error: string | null;
  receivedAt: string;
}

export interface PlatformAuditLogEntry {
  id: string;
  actorUserId: string;
  actorEmail: string;
  action: string;
  targetTenantId: string | null;
  targetTenantName: string | null;
  targetUserId: string | null;
  reason: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminTenantDetail {
  id: string;
  name: string;
  expiryAlertDays: number;
  createdAt: string;
  updatedAt: string;
  usage: {
    stores: number;
    users: number;
    products: number;
    batches: number;
    customers: number;
    salesTotal: number;
    salesLast30dCount: number;
    salesLast30dRevenuePkr: number;
    lastSaleAt: string | null;
  };
  stores: Array<{
    id: string;
    name: string;
    address: string | null;
    currency: string;
    isActive: boolean;
    createdAt: string;
  }>;
  users: Array<{
    id: string;
    name: string;
    email: string;
    phone: string | null;
    isActive: boolean;
    isPlatformAdmin: boolean;
    roles: string[];
    createdAt: string;
  }>;
  subscription: AdminTenantSubscriptionSummary | null;
  invoices: AdminInvoiceSummary[];
  auditLogs: PlatformAuditLogEntry[];
}

export interface AdminUserSummary {
  id: string;
  tenantId: string;
  tenantName: string;
  name: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  isPlatformAdmin: boolean;
  roles: string[];
  createdAt: string;
}

export interface AdminQueueStats {
  name: string;
  available: boolean;
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
}

export interface AdminSystemHealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  timestamp: string;
  uptimeSeconds: number;
  nodeVersion: string;
  memoryMb: {
    rss: number;
    heapUsed: number;
    heapTotal: number;
  };
  database: {
    status: 'connected' | 'disconnected';
    latencyMs?: number;
  };
  redis: {
    status: 'connected' | 'disconnected';
  };
  meilisearch: {
    status: 'connected' | 'disconnected';
  };
  queues: AdminQueueStats[];
}
