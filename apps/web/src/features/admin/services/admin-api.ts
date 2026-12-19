import type {
  AdminInvoiceSummary,
  AdminOverviewResponse,
  AdminPaginatedResponse,
  AdminSystemHealthResponse,
  AdminTenantDetail,
  AdminTenantStatusFilter,
  AdminTenantSummary,
  AdminUserSummary,
  AdminWebhookEventSummary,
  PlatformAuditLogEntry,
} from '@dispenco/types';
import { apiClient } from '@/lib/api';

export interface ListTenantsParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: AdminTenantStatusFilter;
  sortBy?: 'createdAt' | 'name' | 'expiresAt';
  sortOrder?: 'asc' | 'desc';
}

export interface ExtendTrialPayload {
  days: number;
  reason: string;
}

export interface RenewSubscriptionPayload {
  days?: number;
  recordManualInvoice?: boolean;
  amountPkr?: number;
  paymentRef?: string;
  reason: string;
}

export interface UpdateSubscriptionStatusPayload {
  status: 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'EXPIRED' | 'CANCELED';
  reason: string;
}

export interface ListUsersParams {
  page?: number;
  limit?: number;
  search?: string;
  tenantId?: string;
  isActive?: boolean;
  isPlatformAdmin?: boolean;
}

export interface UpdateUserStatusPayload {
  isActive?: boolean;
  revokeSessions?: boolean;
  reason: string;
}

export interface ListInvoicesParams {
  page?: number;
  limit?: number;
  status?: 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'REFUNDED';
  search?: string;
}

export interface ListWebhooksParams {
  page?: number;
  limit?: number;
  onlyErrors?: boolean;
}

export interface ListAuditLogsParams {
  page?: number;
  limit?: number;
  action?: string;
  targetTenantId?: string;
}

export const adminApi = {
  async getOverview(): Promise<AdminOverviewResponse> {
    const { data } = await apiClient.get('/admin/overview');
    return data;
  },

  async listTenants(
    params?: ListTenantsParams,
  ): Promise<AdminPaginatedResponse<AdminTenantSummary>> {
    const { data } = await apiClient.get('/admin/tenants', { params });
    return data;
  },

  async getTenantDetail(tenantId: string): Promise<AdminTenantDetail> {
    const { data } = await apiClient.get(`/admin/tenants/${tenantId}`);
    return data;
  },

  async extendTrial(tenantId: string, payload: ExtendTrialPayload) {
    const { data } = await apiClient.post(
      `/admin/tenants/${tenantId}/subscription/extend-trial`,
      payload,
    );
    return data;
  },

  async renewSubscription(tenantId: string, payload: RenewSubscriptionPayload) {
    const { data } = await apiClient.post(
      `/admin/tenants/${tenantId}/subscription/renew`,
      payload,
    );
    return data;
  },

  async updateSubscriptionStatus(tenantId: string, payload: UpdateSubscriptionStatusPayload) {
    const { data } = await apiClient.patch(
      `/admin/tenants/${tenantId}/subscription/status`,
      payload,
    );
    return data;
  },

  async listUsers(params?: ListUsersParams): Promise<AdminPaginatedResponse<AdminUserSummary>> {
    const { data } = await apiClient.get('/admin/users', { params });
    return data;
  },

  async updateUserStatus(userId: string, payload: UpdateUserStatusPayload) {
    const { data } = await apiClient.patch(`/admin/users/${userId}/status`, payload);
    return data;
  },

  async listInvoices(
    params?: ListInvoicesParams,
  ): Promise<AdminPaginatedResponse<AdminInvoiceSummary>> {
    const { data } = await apiClient.get('/admin/billing/invoices', { params });
    return data;
  },

  async listWebhooks(
    params?: ListWebhooksParams,
  ): Promise<AdminPaginatedResponse<AdminWebhookEventSummary>> {
    const { data } = await apiClient.get('/admin/billing/webhooks', { params });
    return data;
  },

  async getSystemHealth(): Promise<AdminSystemHealthResponse> {
    const { data } = await apiClient.get('/admin/system/health');
    return data;
  },

  async retryFailedQueueJobs(queueName: string, reason: string) {
    const { data } = await apiClient.post(
      `/admin/system/queues/${encodeURIComponent(queueName)}/retry-failed`,
      { reason },
    );
    return data as { success: boolean; queueName: string; retriedCount: number };
  },

  async cleanFailedQueueJobs(queueName: string, reason: string) {
    const { data } = await apiClient.post(
      `/admin/system/queues/${encodeURIComponent(queueName)}/clean-failed`,
      { reason },
    );
    return data as { success: boolean; queueName: string; removedCount: number };
  },

  async triggerSystemScan(
    scanType: 'low-stock' | 'expiry' | 'anomalies' | 'search-sync',
    reason: string,
  ) {
    const { data } = await apiClient.post(`/admin/system/scans/${scanType}`, { reason });
    return data as { success: boolean; scanType: string; details: Record<string, unknown> };
  },

  async listAuditLogs(
    params?: ListAuditLogsParams,
  ): Promise<AdminPaginatedResponse<PlatformAuditLogEntry>> {
    const { data } = await apiClient.get('/admin/audit-logs', { params });
    return data;
  },
};
